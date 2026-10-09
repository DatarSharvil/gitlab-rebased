import { describe, expect, it, vi } from 'vitest';
import type { GitLabTransport } from '~/cli/client';
import { publicCorpus } from '~/cli/published_data_double';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { aRationing } from '../serving/rationing';
import type { StoredReport } from '../serving/store';
import { subjectIdOf } from '../serving/viewing';
import { SESSION } from '../session/jar';
import { A_USER, anInstance, THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore, EVERY_RUN, NO_PAGES } from '../testing/memoryStore';
import { GATHERED } from '../testing/storeDouble';
import { type Asking, askForARun, runAsked } from './asking';
import { aRunQueue } from './queue';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const AN_HOUR_MS = 3_600_000;

const NEVER_ANSWERING: GitLabTransport = { gql: () => new Promise(() => undefined), rest: () => new Promise(() => undefined) }; // biome-ignore format: one double a line

const asking = (through = NEVER_ANSWERING) => {
  const store = aStore();
  const deps: Asking = {
    application: THE_INSTANCE,
    sessions: store,
    reports: store,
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

  it('queues a run of the session’s subject on the session’s instance, whoever else the body names', async () => {
    const { store, deps, aSession } = asking();
    const body = { year: 2026, username: 'somebody-else', instanceUrl: 'https://elsewhere.example.com' };
    const answer = await askForARun(posting(body, await aSession()), deps);

    expect(answer.status).toBe(202);
    expect(await store.runs(EVERY_RUN)).toEqual([
      expect.objectContaining({ username: 'rebased-reviewer', instanceUrl: THE_INSTANCE.instanceUrl, year: '2026' }),
    ]);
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

describe('asking for the graph of a report', () => {
  const reportOf = (subjectId: string): StoredReport => ({
    subjectId,
    username: A_USER.username,
    year: '2026',
    provenance: GATHERED,
    report: publicCorpus,
  });

  it('queues a graph run of the report of the session’s subject', async () => {
    const { store, deps, aSession } = asking();

    await store.write(reportOf(subjectIdOf(A_USER.id)), NO_PAGES);
    const answer = await askForARun(posting({ year: 2026, graph: true }, await aSession()), deps);

    expect(answer.status).toBe(202);
    expect(await store.runs(EVERY_RUN)).toEqual([expect.objectContaining({ username: A_USER.username, graph: true })]);
  });

  it.each([
    ['no report of the year', []],
    ['the report of another account that held the name', [reportOf(subjectIdOf(A_USER.id + 1))]],
  ])('refuses one where the service holds %s, queuing nothing', async (_case, reports) => {
    const { store, deps, aSession } = asking();

    for (const held of reports) await store.write(held, NO_PAGES);
    const answer = await askForARun(posting({ year: 2026, graph: true }, await aSession()), deps);

    expect(answer.status).toBe(404);
    expect(await store.runs(EVERY_RUN)).toEqual([]);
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
