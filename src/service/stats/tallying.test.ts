import { describe, expect, it } from 'vitest';
import { aStore } from '../testing/memoryStore';
import { report } from '../testing/storeContract';
import { statsFor, statsToken } from './tallying';

const TOKEN = 'a-stats-token-of-24-chars-or-more';

const DECEMBER = Date.parse('2026-12-01T00:00:00.000Z');

const asked = (body: unknown, authorization = `Bearer ${TOKEN}`) => {
  const sent = JSON.stringify(body);

  return new Request('https://rebased.example.com/stats', {
    method: 'POST',
    headers: { authorization, 'content-type': 'application/json', 'content-length': String(sent.length) },
    body: sent,
  });
};

const aSeason = async () => {
  const store = aStore(report(), report({ subjectId: 'gid://gitlab/User/2', username: 'Bob' }));
  const on = { subject: 'alice', year: '2026', day: '2026-12-01' };

  for (const subjectId of ['gid://gitlab/User/1', 'gid://gitlab/User/2', 'gid://gitlab/User/3']) {
    await store.came(subjectId, 'signed in', DECEMBER);
  }
  await store.came('gid://gitlab/User/1', 'published', DECEMBER);
  await store.came('gid://gitlab/User/2', 'published', DECEMBER);
  for (let visit = 0; visit < 10; visit++) await store.count(on, { source: 'linkedin' });
  await store.count({ ...on, subject: 'bob', day: '2026-12-02' }, { source: 'none' });
  await store.count(on, { measure: 'unfurl', class: 'slack' });
  await store.count(on, { measure: 'card_fetch', class: 'slack' });
  await store.count(on, { measure: 'bot', class: '' });
  await store.count(on, { measure: 'own_visit', class: '' });
  return store;
};

describe('the season’s numbers, answered to a token', () => {
  it('answers nothing, as if there were no route, with the token unset', async () => {
    const answer = await statsFor(asked({}), { token: statsToken({}), store: aStore() });

    expect(answer.status).toBe(404);
  });

  it('refuses a token shorter than 24 characters, rather than answer to one', () => {
    expect(() => statsToken({ REBASED_STATS_TOKEN: 'short' })).toThrow('REBASED_STATS_TOKEN');
  });

  it.each([
    ['no token', ''],
    ['another token', `Bearer ${TOKEN}x`],
  ])('answers no number to a request with %s', async (_case, authorization) => {
    const answer = await statsFor(asked({}, authorization), { token: TOKEN, store: await aSeason() });

    expect(answer.status).toBe(401);
  });

  it('answers the season by day and in total, in counts that name nobody, for no cache to keep', async () => {
    const answer = await statsFor(asked({}), { token: TOKEN, store: await aSeason(), now: DECEMBER });

    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.json()).toEqual({
      seasons: {
        2026: {
          signedIn: 3,
          started: 0,
          published: 2,
          publishRate: 2 / 3,
          team: 0,
          community: 2,
          onBothPaths: 0,
          takenDown: 0,
          pagesVisited: { '1+': 2, '10+': 1, '100+': 0 },
          mostViews: 10,
          visits: { linkedin: 10, none: 1 },
          unfurls: { slack: 1 },
          cardFetches: { slack: 1 },
          bots: 1,
          ownVisits: 1,
          days: {
            '2026-12-01': { visits: { linkedin: 10 }, unfurls: { slack: 1 }, cardFetches: { slack: 1 }, bots: 1, ownVisits: 1 }, // biome-ignore format: one day a line
            '2026-12-02': { visits: { none: 1 }, unfurls: {}, cardFetches: {}, bots: 0, ownVisits: 0 },
          },
        },
      },
    });
  });

  it('splits who published into team and community, and counts who also published on a fork, by username', async () => {
    const roster = { team: ['BOB', 'bob', 'dave'], forks: ['alice', 'carol'] };
    const answer = await statsFor(asked(roster), { token: TOKEN, store: await aSeason(), now: DECEMBER });

    expect((await answer.json()).seasons[2026]).toMatchObject({ team: 1, community: 1, onBothPaths: 1 });
  });
});
