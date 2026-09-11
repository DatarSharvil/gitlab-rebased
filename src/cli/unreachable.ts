/**
 * One refusal arrives in three shapes, and only one of them is an error.
 *
 * `refused` — a fine-grained token asking for a project or group outside its reach gets `403`
 * with `insufficient_granular_scope`. `notFound` — a project or group that is private to you
 * answers `404`, to either token class. `absent` — the same refusal over GraphQL, where the root
 * field resolves `null` under a clean `200` with no `errors` entry, so nothing throws and there is
 * no status to read.
 *
 * The status alone decides, rather than the code in the body: `insufficient_granular_scope`
 * reaches us only as a substring of a message, and every other cause of a `403` here lands on the
 * same disposition anyway — not provably readable, so redact.
 */
export type Unreachable = 'refused' | 'notFound' | 'absent';

export const unreachableStatus = (status: number | undefined): Unreachable | undefined => {
  if (status === 403) {
    return 'refused';
  }
  return status === 404 ? 'notFound' : undefined;
};

export type UnreachableCounts = Record<Unreachable, number>;

const noneUnreachable = (): UnreachableCounts => ({ refused: 0, notFound: 0, absent: 0 });

/**
 * A count, not an inventory: `#fetch` already logs every refusal it saw, one line each, and what
 * no reader can get from those lines is that there were twelve of them and the report is short
 * because of it.
 */
export class UnreachableTally {
  #counts: UnreachableCounts = noneUnreachable();

  record(kind: Unreachable): void {
    this.#counts[kind]++;
  }

  /** Reads the counts and resets them, so each processor reports its own losses, and once. */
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
