import { describe, expect, it, vi } from 'vitest';
import { NEVER_ANSWERING } from '~/cli/testing/failing';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { aRationing } from '../serving/rationing';
import { SESSION } from '../session/jar';
import { anInstance, THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore, EVERY_RUN } from '../testing/memoryStore';
import { type Asking, askForARun, runAsked } from './asking';
import { aRunQueue } from './queue';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const AN_HOUR_MS = 3_600_000;

const asking = (through = NEVER_ANSWERING) => {
  const store = aStore();
  const deps: Asking = {
    application: THE_INSTANCE,
    sessions: store,
    queue: aRunQueue(through, store, 1, () => NOW),
    send: anInstance().send,
    now: NOW,
    rationing: aRationing(),
  };
  const aSession = async (): Promise<string> =>
    `${SESSION}=${await store.open({ accessToken: 'an-access-token', expiresAt: NOW + AN_HOUR_MS })}`;

  return { store, deps, aSession };
};

const posting = (body: unknown, cookie?: string): Request => {
  const sent = JSON.stringify(body);

  return new Request('https://rebased.example.com/runs', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': String(sent.length), ...(cookie && { cookie }) },
    body: sent,
  });
};

const getting = (cookie?: string): Request =>
  new Request('https://rebased.example.com/runs', { headers: cookie === undefined ? {} : { cookie } });

describe('asking for a run', () => {
  it('answers 401 without a session, queuing nothing', async () => {
    const { store, deps } = asking();
    const answer = await askForARun(posting({ year: 2026 }), deps);

    expect(answer.status).toBe(401);
    expect(await store.runs(EVERY_RUN)).toEqual([]);
  });

  it('says runs are unavailable where the service account is withheld', async () => {
    const { deps, aSession } = asking();
    const answer = await askForARun(posting({ year: 2026 }, await aSession()), { ...deps, queue: undefined });

    expect(answer.status).toBe(503);
    expect(await answer.json()).toEqual({ refused: expect.stringContaining('unavailable') });
  });

  it('queues a run of the session’s subject on the session’s instance, whoever else the body names, as theirs and starting', async () => {
    const { store, deps, aSession } = asking();
    const body = { year: 2026, username: 'somebody-else', instanceUrl: 'https://elsewhere.example.com' };
    const answer = await askForARun(posting(body, await aSession()), deps);

    expect(answer.status).toBe(202);
    expect(await store.runs(EVERY_RUN)).toEqual([
      expect.objectContaining({ username: 'rebased-reviewer', instanceUrl: THE_INSTANCE.instanceUrl, year: '2026' }),
    ]);
    expect((await store.runs(EVERY_RUN))[0]?.askedBy).toBe('gid://gitlab/User/42');
    expect(await store.season(2026)).toMatchObject({ started: 1 });
  });

  it.each([
    ['before 2025', 2024],
    ['after this one', 2028],
  ])('answers 400 to a year %s, queueing nothing', async (_case, year) => {
    const { store, deps, aSession } = asking();
    const answer = await askForARun(posting({ year }, await aSession()), deps);

    expect(answer.status).toBe(400);
    expect(await answer.json()).toEqual({ refused: expect.stringContaining('from 2025') });
    expect(await store.runs(EVERY_RUN)).toEqual([]);
  });

  it('counts nobody as starting once the service is shutting down, nothing being queued', async () => {
    const { store, deps, aSession } = asking();

    await deps.queue?.stop();
    await askForARun(posting({ year: 2026 }, await aSession()), deps);

    expect(await store.season(2026)).toMatchObject({ started: 0 });
  });

  it('answers 429 within the cooldown after a stored run of the year, saying when to ask again', async () => {
    const { deps, aSession } = asking(gitlabDouble(NOTHING_FOREIGN_IS_READABLE));
    const session = await aSession();

    await askForARun(posting({ year: 2026 }, session), deps);
    await vi.waitFor(async () => expect(await (await runAsked(getting(session), deps)).json()).toMatchObject({ state: 'stored' })); // biome-ignore format: one wait a line
    const answer = await askForARun(posting({ year: 2026 }, await aSession()), deps);

    expect(answer.status).toBe(429);
    expect(answer.headers.get('retry-after')).toBe('600');
    expect(await answer.json()).toEqual({ refused: expect.stringContaining('2027-01-02T03:14:05.000Z') });
  });
});

describe('a run asked for', () => {
  it('answers its state to the session that asked for it, and to no other', async () => {
    const { deps, aSession } = asking();
    const theirs = await aSession();
    await askForARun(posting({ year: 2026 }, theirs), deps);

    expect((await runAsked(getting(theirs), deps)).status).toBe(200);
    expect((await runAsked(getting(await aSession()), deps)).status).toBe(404);
    expect((await runAsked(getting(), deps)).status).toBe(401);
  });
});
