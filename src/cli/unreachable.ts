/** `absent` is the same refusal over GraphQL: a `null` root field under a clean `200`, with no status to read. */
export type Unreachable = 'refused' | 'notFound' | 'absent';

export const unreachableStatus = (status: number | undefined): Unreachable | undefined => {
  // The status alone decides: every other cause of a `403` is not provably readable either, so redact.
  if (status === 403) {
    return 'refused';
  }
  return status === 404 ? 'notFound' : undefined;
};

export type UnreachableCounts = Record<Unreachable, number>;

const noneUnreachable = (): UnreachableCounts => ({ refused: 0, notFound: 0, absent: 0 });

/** A count, not an inventory: `#fetch` already logs each refusal, and no reader can total those lines. */
export class UnreachableTally {
  #counts: UnreachableCounts = noneUnreachable();

  record(kind: Unreachable): void {
    this.#counts[kind]++;
  }

  drain(): UnreachableCounts {
    const counts = this.#counts;
    this.#counts = noneUnreachable();
    return counts;
  }
}

const CAUSES: Record<Unreachable, string> = {
  refused: 'refused (a fine-grained token reads a project or group you are not a member of only if it is public)',
  notFound: 'not found (private to you, whichever token class you use)',
  absent: 'answered with no project or group (the same refusal without an error, or a field your licence withholds)',
};

const ORDER: Unreachable[] = ['refused', 'notFound', 'absent'];

export const describeUnreachable = (counts: UnreachableCounts): string | undefined => {
  const clauses = ORDER.filter((kind) => counts[kind] > 0).map((kind) => `${counts[kind]} ${CAUSES[kind]}`);
  if (clauses.length === 0) {
    return undefined;
  }

  const total = ORDER.reduce((sum, kind) => sum + counts[kind], 0);
  return (
    `Could not read ${total} of the projects and groups this step asked for: ${clauses.join('; ')}. ` +
    'A record that needed one is redacted, and the graph is missing its edges.'
  );
};
