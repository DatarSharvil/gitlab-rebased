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
    `Read up to a bound and no further on ${clauses.join(', ')}, and found more past it. ` +
    'Whatever sat past the bound is missing from the figures they feed.'
  );
};
