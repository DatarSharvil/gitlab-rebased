import { describe, expect, it } from 'vitest';
import type { Health } from '../logging/health';
import { aRationing } from '../serving/rationing';
import type { BoardScore, StoredReport } from '../serving/store';
import { SESSION } from '../session/jar';
import { A_USER, anInstance, THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { report } from '../testing/storeContract';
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

const showing = async (bests: readonly BoardScore[], over: Partial<Showing> = {}, reports: StoredReport[] = []) => {
  const store = aStore(...reports);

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
      profile: 'https://gitlab.example.com/player_21',
      report: undefined,
    });
  });

  it('links each name to its profile on the instance the service signs in with', async () => {
    const { deps } = await showing([{ ...player(1), username: 'a.b-c' }]);
    const { shown } = await showTheBoard(at(''), deps);

    expect(shown.kind === 'board' && shown.rows[0].profile).toBe('https://gitlab.example.com/a.b-c');
  });

  it('links no name where the service signs in with no instance', async () => {
    const { deps } = await showing([player(1)], { application: undefined });
    const { shown } = await showTheBoard(at(''), deps);

    expect(shown.kind === 'board' && shown.rows[0].profile).toBeUndefined();
  });

  it('links an emblem to its account’s newest revealed report, and none for an account holding none', async () => {
    const reports = [
      report({ subjectId: 'gid://gitlab/User/101', username: 'player.one', year: '2025' }),
      report({ subjectId: 'gid://gitlab/User/101', username: 'player.one', year: '2026', revealed: false }),
    ];
    const { deps } = await showing([player(1), player(2)], {}, reports);
    const { shown } = await showTheBoard(at(''), deps);

    expect(shown.kind === 'board' && shown.rows.map(({ report }) => report)).toEqual(['/player.one/2025', undefined]);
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

  it('tells a signed-in viewer whose row is on another page their place, linking that page of the whole board', async () => {
    const { deps, aSession } = await showing([...THREE_PAGES, { ...YOUR_BEST, score: 1 }]);
    const cookie = await aSession();

    expect((await showTheBoard(at('', cookie), deps)).shown).toMatchObject({
      place: { kind: 'placed', rank: 46, score: 1, at: '/bug-run/leaderboard?page=3' },
    });
    expect((await showTheBoard(at('?q=player_1', cookie), deps)).shown).toMatchObject({
      place: { kind: 'placed', rank: 46, score: 1, at: '/bug-run/leaderboard?page=3' },
    });
  });

  it('tells a signed-in viewer no place on the page holding their row', async () => {
    const { deps, aSession } = await showing([player(1), YOUR_BEST]);

    expect((await showTheBoard(at('', await aSession()), deps)).shown).toMatchObject({ place: undefined });
  });

  it('tells a signed-in viewer not on the board yet that they are not', async () => {
    const { deps, aSession } = await showing(THREE_PAGES);

    expect((await showTheBoard(at('', await aSession()), deps)).shown).toMatchObject({ place: { kind: 'unplaced' } });
  });

  it('tells a reader who is signed out no place', async () => {
    const { deps } = await showing([...THREE_PAGES, YOUR_BEST]);

    expect((await showTheBoard(at('?page=3'), deps)).shown).toMatchObject({ place: undefined });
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
    const store: Showing['store'] = {
      boardPage: () => Promise.reject(unreadable),
      boardPlaceOf: async () => undefined,
    };
    const { deps } = await showing([], { store, storeHealth });

    expect(await showTheBoard(at(''), deps)).toMatchObject({ shown: { kind: 'failed' }, status: 503 });
    expect(told).toEqual([unreadable]);
  });
});
