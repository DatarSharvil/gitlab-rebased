export interface Bounded<TNode> {
  nodes: TNode[];
  pageInfo: {
    hasNextPage: boolean;
  };
}

const overflowed = (value: object): boolean => {
  const pageInfo = (value as { pageInfo?: unknown }).pageInfo;

  return (
    typeof pageInfo === 'object' &&
    pageInfo !== null &&
    (pageInfo as { hasNextPage?: unknown }).hasNextPage === true &&
    !('endCursor' in pageInfo)
  );
};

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
