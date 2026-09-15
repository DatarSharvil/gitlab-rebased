/** Selects `hasNextPage` alone: what limits it is a bound this run set, not a cursor to follow. */
export interface Bounded<TNode> {
  nodes: TNode[];
  pageInfo: {
    hasNextPage: boolean;
  };
}

/** Off the shape, not a field list, so a connection added to a query is watched with nowhere to register it. */
const overflowed = (value: object): boolean => {
  const pageInfo = (value as { pageInfo?: unknown }).pageInfo;

  return (
    typeof pageInfo === 'object' &&
    pageInfo !== null &&
    (pageInfo as { hasNextPage?: unknown }).hasNextPage === true &&
    // A cursor is what makes a connection walked; with none, a further page is a bound that was wrong.
    !('endCursor' in pageInfo)
  );
};

/** One entry per record rather than per field: the count a reader acts on is how many records lost something. */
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

/** A count rather than an inventory: naming the records the loss happened to would publish them. */
export class TruncationTally {
  #counts = new Map<string, number>();

  record(field: string): void {
    this.#counts.set(field, (this.#counts.get(field) ?? 0) + 1);
  }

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
