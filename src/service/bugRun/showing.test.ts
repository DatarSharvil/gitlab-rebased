import { describe, expect, it } from 'vitest';
import type { Health } from '../logging/health';
import { aRationing } from '../serving/rationing';
import type { BoardScore, Store } from '../serving/store';
import { SESSION } from '../session/jar';
import { A_USER, anInstance, THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { type Showing, showTheBoard } from './showing';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const AN_HOUR_MS = 3_600_000;

const YOURS = `gid://gitlab/User/${A_USER.id}`;

const player = (n: number): BoardScore => ({
  subjectId: `gid://gitlab/User/${n + 100}`,
  username: `player_${n}`,
  score: 1000 - n,
  reachedAt: NOW - n,
  archetype: null,
});

const YOUR_BEST: BoardScore = { ...player(5), subjectId: YOURS, username: A_USER.username };

const showing = async (bests: readonly BoardScore[], over: Partial<Showing> = {}) => {
  const store = aStore();

  for (const best of bests) await store.keepBest(best);

  const deps: Showing = {
    application: THE_INSTANCE,
    sessions: store,
    store,
    send: anInstance().send,
    now: NOW,
    rationing: aRationing(),
    ...over,
  };
  const aSession = async (): Promise<string> =>
    `${SESSION}=${await store.open({ accessToken: 'an-access-token', expiresAt: NOW + AN_HOUR_MS })}`;

  return { deps, aSession };
};

const at = (query: string, cookie?: string): Request =>
  new Request(`https://rebased.example.com/bug-run/leaderboard${query}`, {
    headers: cookie === undefined ? {} : { cookie },
  });

const QUIET: Health<never> = { failed: () => undefined, answered: () => undefined };

const THREE_PAGES = Array.from({ length: 45 }, (_, n) => player(n + 1));

describe('showing the board', () => {
  it('shows the page and search the address asks for, linking the pages either side', async () => {
    const { deps } = await showing(THREE_PAGES);
    const { shown } = await showTheBoard(at('?page=2&q=PLAYER_'), deps);

    expect(shown).toMatchObject({
      kind: 'board',
      page: 2,
      pages: 3,
      search: 'PLAYER_',
      previous: '/bug-run/leaderboard?q=PLAYER_',
      next: '/bug-run/leaderboard?page=3&q=PLAYER_',
    });
    expect(shown.kind === 'board' && shown.rows[0]).toEqual({
      rank: 21,
      subjectId: 'gid://gitlab/User/121',
      username: 'player_21',
      score: 979,
      archetype: null,
      yours: false,
    });
  });

  it('links no page before the first, nor after the last', async () => {
    const { deps } = await showing(THREE_PAGES);

    expect((await showTheBoard(at(''), deps)).shown).toMatchObject({ previous: undefined, next: expect.any(String) });
    expect((await showTheBoard(at('?page=99'), deps)).shown).toMatchObject({
      page: 3,
      previous: '/bug-run/leaderboard?page=2',
      next: undefined,
    });
  });

  it('marks the signed-in viewer’s row as theirs, and no other', async () => {
    const { deps, aSession } = await showing([player(1), YOUR_BEST, player(9)]);
    const { shown, signedIn } = await showTheBoard(at('', await aSession()), deps);

    expect(signedIn).toBe(true);
    expect(shown.kind === 'board' && shown.rows.map(({ username, yours }) => [username, yours])).toEqual([
      ['player_1', false],
      [A_USER.username, true],
      ['player_9', false],
    ]);
  });

  it('marks no row for a reader who is signed out', async () => {
    const { deps } = await showing([YOUR_BEST]);
    const { shown, signedIn } = await showTheBoard(at(''), deps);

    expect(signedIn).toBe(false);
    expect(shown.kind === 'board' && shown.rows.some(({ yours }) => yours)).toBe(false);
  });

  it('says nothing of signing in where the service offers no sign-in', async () => {
    const { deps } = await showing([YOUR_BEST], { application: undefined });

    expect((await showTheBoard(at(''), deps)).signedIn).toBeUndefined();
  });

  it('says nothing of signing in where the instance does not say who is signed in', async () => {
    const { deps, aSession } = await showing([YOUR_BEST], {
      send: anInstance({ user: { status: 503 } }).send,
      health: QUIET,
    });

    expect((await showTheBoard(at('', await aSession()), deps)).signedIn).toBeUndefined();
  });

  it('is never kept by a cache, as it is another page for each viewer', async () => {
    const { deps } = await showing(THREE_PAGES);

    expect((await showTheBoard(at(''), deps)).headers).toEqual({ 'cache-control': 'no-store' });
  });

  it('shows a board it could not read as failed, answered 503, and tells the store’s health', async () => {
    const told: unknown[] = [];
    const storeHealth: Health<unknown> = { failed: (cause) => told.push(cause), answered: () => undefined };
    const unreadable = new Error('the store went away');
    const store: Pick<Store, 'boardPage'> = { boardPage: () => Promise.reject(unreadable) };
    const { deps } = await showing([], { store, storeHealth });

    expect(await showTheBoard(at(''), deps)).toMatchObject({ shown: { kind: 'failed' }, status: 503 });
    expect(told).toEqual([unreadable]);
  });
});
