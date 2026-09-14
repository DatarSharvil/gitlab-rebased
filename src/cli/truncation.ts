/**
 * A connection is walked or it is bounded, and the query is where it says which.
 *
 * A **walked** connection selects the cursor its next page is asked for with, and `walkConnection`
 * follows that cursor until the server reports there is nothing after it. A **bounded** connection
 * selects `hasNextPage` alone: no cursor, because what limits it is something this run can point
 * at — the list of ids it asked for, a depth GitLab caps, a field only ever read for whether it is
 * empty.
 *
 * Which leaves one answer neither kind accounts for: a bounded connection reporting a page there
 * is no way to ask for. That is a bound that turned out to be wrong, and it is the whole reason
 * this file exists. The alternative is what the gather did until now — a full page, read as the
 * whole of it, and records missing from the report with nothing said.
 */

/** A connection the run bounds rather than walks: everything it asked for, and whether that was all. */
export interface Bounded<TNode> {
  nodes: TNode[];
  pageInfo: {
    hasNextPage: boolean;
  };
}

/**
 * A connection that came back over its bound. Read off the shape rather than off a list of fields,
 * so a connection added to a query is watched from the moment it selects a page info — there is no
 * second place to remember to register it in.
 *
 * The cursor is what makes a connection walked, so selecting one on a connection nothing walks
 * would take it out of this quietly. `Bounded` has no cursor to read, which is what stops a
 * selection nobody can use from being added on purpose.
 */
const overflowed = (value: object): boolean => {
  const pageInfo = (value as { pageInfo?: unknown }).pageInfo;

  return (
    typeof pageInfo === 'object' &&
    pageInfo !== null &&
    (pageInfo as { hasNextPage?: unknown }).hasNextPage === true &&
    !('endCursor' in pageInfo)
  );
};

/**
 * Every bounded connection in one answer that held more than its bound, by the field it hangs off.
 * One entry per record rather than per field, because the count a reader acts on is how many
 * records lost something.
 */
export const truncationsIn = (answer: unknown): string[] => {
  const found: string[] = [];

  const visit = (value: unknown, field: string | undefined): void => {
    if (Array.isArray(value)) {
      for (const entry of value) {
        visit(entry, field);
      }
      return;
    }
    if (typeof value !== 'object' || value === null) {
      return;
    }
    if (field !== undefined && overflowed(value)) {
      found.push(field);
    }
    for (const [key, nested] of Object.entries(value)) {
      visit(nested, key);
    }
  };

  visit(answer, undefined);
  return found;
};

/**
 * How many records lost part of each field. A count rather than an inventory, for the reason
 * `UnreachableTally` gives: the loss is a property of the run, and naming the records it happened
 * to would publish them.
 */
export class TruncationTally {
  #counts = new Map<string, number>();

  record(field: string): void {
    this.#counts.set(field, (this.#counts.get(field) ?? 0) + 1);
  }

  /** Reads the counts and resets them, so each processor reports its own losses, and once. */
  drain(): ReadonlyMap<string, number> {
    const counts = this.#counts;
    this.#counts = new Map();
    return counts;
  }
}

export const describeTruncated = (counts: ReadonlyMap<string, number>): string | undefined => {
  if (counts.size === 0) {
    return undefined;
  }

  const clauses = [...counts]
    .sort(([one], [other]) => (one < other ? -1 : 1))
    .map(([field, count]) => `${count} ${field}`);

  return (
    `Read one page and no more of ${clauses.join(', ')}: this run bounds those rather than walking them, ` +
    'and found more than the bound holds. Whatever sat past that page is missing from the figures they feed.'
  );
};
