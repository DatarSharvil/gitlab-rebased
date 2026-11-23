import { usernameKey } from '~/shared/usernames';
import { TEAM_YML, teamIn } from '../season/team';
import type { GatherRun, ReportAddress } from '../serving/store';

export const CHUNKS = 10;

export const FEWEST_USERNAMES = 2000;

export const BATCH_YEAR = 2026;

const READ_WITHIN_MS = 20_000;

/** GitLab's own rule for a username, less what it refuses at the end of one. */
export const A_USERNAME = /^[A-Za-z0-9_.][A-Za-z0-9_.-]{0,254}$/;

export type ChunkState = 'not run' | 'running' | 'done' | 'stopped';

export interface Chunk {
  readonly chunk: number;
  readonly people: number;
  readonly stored: number;
  readonly going: number;
  readonly stopped: number;
  readonly notRun: number;
  readonly state: ChunkState;
}

export type Unread = 'unanswered' | 'refused' | 'cut short' | 'too few';

export interface Unreadable {
  readonly unread: string;
  readonly why: Unread;
}

export type Team = { readonly usernames: readonly string[] } | Unreadable;

export type Batch = { readonly chunks: readonly Chunk[] } | Unreadable;

type Standing = 'stored' | 'going' | 'stopped' | 'notRun';

const FNV_OFFSET = 0x811c9dc5;

const FNV_PRIME = 0x01000193;

export const chunkOf = (username: string): number => {
  let hash = FNV_OFFSET;

  for (const unit of usernameKey(username)) hash = Math.imul(hash ^ unit.charCodeAt(0), FNV_PRIME);
  return ((hash >>> 0) % CHUNKS) + 1;
};

export const teamFrom = async (send: typeof fetch): Promise<Team> => {
  const answer = await send(TEAM_YML, { signal: AbortSignal.timeout(READ_WITHIN_MS) }).catch(() => undefined);

  if (answer === undefined) return { unread: 'team.yml did not answer.', why: 'unanswered' };
  if (!answer.ok) return { unread: `team.yml answered ${answer.status}.`, why: 'refused' };

  const yml = await answer.text().catch(() => undefined);

  if (yml === undefined) return { unread: 'team.yml stopped arriving part way.', why: 'cut short' };

  const named = teamIn(yml).map(({ username }) => usernameKey(username));
  const usernames = [...new Set(named)].filter((username) => A_USERNAME.test(username));

  return usernames.length < FEWEST_USERNAMES
    ? { unread: `team.yml names ${usernames.length} usernames, fewer than ${FEWEST_USERNAMES}.`, why: 'too few' }
    : { usernames };
};

export const inChunk = (usernames: readonly string[], chunk: number): string[] =>
  usernames.filter((username) => chunkOf(username) === chunk);

const standingsOf = (stored: readonly ReportAddress[], runs: readonly GatherRun[]): Map<string, Standing> => {
  const standing = new Map<string, Standing>();
  const year = String(BATCH_YEAR);

  for (const run of runs) {
    if (run.year !== year || standing.get(usernameKey(run.username)) === 'going') continue;
    if (run.endedAt === undefined) standing.set(usernameKey(run.username), 'going');
    else if (run.failure !== undefined) standing.set(usernameKey(run.username), 'stopped');
  }
  for (const address of stored) if (address.year === year) standing.set(usernameKey(address.username), 'stored');
  return standing;
};

const chunkStateOf = ({ going, stopped, notRun }: Omit<Chunk, 'chunk' | 'state'>): ChunkState => {
  if (going > 0) return 'running';
  if (stopped + notRun === 0) return 'done';
  return stopped === 0 ? 'not run' : 'stopped';
};

export const unrun = (
  usernames: readonly string[],
  stored: readonly ReportAddress[],
  runs: readonly GatherRun[],
): string[] => {
  const standing = standingsOf(stored, runs);

  return usernames.filter((username) => !['stored', 'going'].includes(standing.get(username) ?? 'notRun'));
};

export const chunksOf = (
  usernames: readonly string[],
  stored: readonly ReportAddress[],
  runs: readonly GatherRun[],
): Chunk[] => {
  const standing = standingsOf(stored, runs);

  return Array.from({ length: CHUNKS }, (_, at) => {
    const people = inChunk(usernames, at + 1);
    const counted = (as: Standing) => people.filter((username) => (standing.get(username) ?? 'notRun') === as).length;
    const counts = {
      people: people.length,
      stored: counted('stored'),
      going: counted('going'),
      stopped: counted('stopped'),
      notRun: counted('notRun'),
    };

    return { chunk: at + 1, ...counts, state: chunkStateOf(counts) };
  });
};
