import { beforeEach, describe, expect, it } from 'vitest';
import type { GitLabTransport } from '~/cli/client';
import { aRunQueue } from '../running/queue';
import { aRationing } from '../serving/rationing';
import type { StoredReport } from '../serving/store';
import { SESSION } from '../session/jar';
import { A_USER, anInstance, THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore, EVERY_RUN } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { GATHERED } from '../testing/storeDouble';
import { type TakingDown, takeDownAYear, yearsYouHold } from './takingDown';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const AN_HOUR_MS = 3_600_000;

const NEVER_ANSWERING: GitLabTransport = { gql: () => new Promise(() => undefined), rest: () => new Promise(() => undefined) }; // biome-ignore format: one double a line

const YOURS = `gid://gitlab/User/${A_USER.id}`;

const report = (over: Partial<StoredReport> = {}): StoredReport => ({
  subjectId: YOURS,
  username: A_USER.username,
  year: '2026',
  provenance: GATHERED,
  report: { user_info: { username: A_USER.username } },
  ...over,
});

const takingDown = (...reports: StoredReport[]) => {
  const store = aStore(...reports);
  const deps: TakingDown = {
    application: THE_INSTANCE,
    sessions: store,
    store,
    queue: aRunQueue(NEVER_ANSWERING, store, 1, () => NOW),
    send: anInstance().send,
    now: NOW,
    rationing: aRationing(),
  };
  const aSession = async (): Promise<string> =>
    `${SESSION}=${await store.open({ accessToken: 'an-access-token', expiresAt: NOW + AN_HOUR_MS })}`;

  return { store, deps, aSession };
};

const deleting = (body: unknown, cookie?: string): Request => {
  const sent = JSON.stringify(body);

  return new Request('https://rebased.example.com/years', {
    method: 'DELETE',
    headers: { 'content-type': 'application/json', 'content-length': String(sent.length), ...(cookie && { cookie }) },
    body: sent,
  });
};

const getting = (cookie?: string): Request =>
  new Request('https://rebased.example.com/years', { headers: cookie === undefined ? {} : { cookie } });

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

describe('the years a signed-in subject holds', () => {
  it('are their account’s, newest first, each at the address it answers at, whatever name it was stored under', async () => {
    const { deps, aSession } = takingDown(
      report({ year: '2025', username: 'reviewer-before' }),
      report(),
      report({ subjectId: 'gid://gitlab/User/7', username: 'somebody-else' }),
    );
    const answer = await yearsYouHold(getting(await aSession()), deps);

    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.json()).toEqual({
      years: [
        { year: '2026', at: `/${A_USER.username}/2026` },
        { year: '2025', at: '/reviewer-before/2025' },
      ],
    });
  });

  it('answers 401 to nobody signed in', async () => {
    const { deps } = takingDown(report());

    expect((await yearsYouHold(getting(), deps)).status).toBe(401);
  });
});

describe('a year taken down', () => {
  it('is gone, its run with it, and the log says which year and never whose', async () => {
    const { store, deps, aSession } = takingDown(report(), report({ year: '2025' }));
    const session = await aSession();

    await deps.queue?.ask({ username: A_USER.username, instanceUrl: THE_INSTANCE.instanceUrl, year: 2026 }, session);
    const answer = await takeDownAYear(deleting({ year: 2026 }, session), deps);

    expect(answer.status).toBe(204);
    expect(await store.list()).toEqual([{ subjectId: YOURS, username: A_USER.username, year: '2025' }]);
    expect(await store.runs(EVERY_RUN)).toEqual([]);
    expect(deps.queue?.stateOf(session)).toEqual({ state: 'stopped' });
    expect(written).toEqual([
      expect.objectContaining({ severity: 'INFO', message: 'Report taken down', year: '2026' }),
    ]);
    expect(JSON.stringify(written)).not.toContain(A_USER.username);
  });

  it('is the signed-in account’s alone, whatever the body names', async () => {
    const theirs = report({ subjectId: 'gid://gitlab/User/7', username: 'somebody-else' });
    const { store, deps, aSession } = takingDown(theirs);
    const body = { year: 2026, username: 'somebody-else', subjectId: theirs.subjectId };

    expect((await takeDownAYear(deleting(body, await aSession()), deps)).status).toBe(204);
    expect(await store.list()).toHaveLength(1);
  });

  it('answers 204 again for a year already gone, writing nothing, there being nothing left to take', async () => {
    const { deps, aSession } = takingDown();

    expect((await takeDownAYear(deleting({ year: 2026 }, await aSession()), deps)).status).toBe(204);
    expect(written).toEqual([]);
  });

  it('is taken down where runs are unavailable, there being no queue to drop one from', async () => {
    const { store, deps, aSession } = takingDown(report());

    expect((await takeDownAYear(deleting({ year: 2026 }, await aSession()), { ...deps, queue: undefined })).status).toBe(204); // biome-ignore format: one request a line
    expect(await store.list()).toEqual([]);
  });

  it('answers 401 to nobody signed in, taking nothing', async () => {
    const { store, deps } = takingDown(report());

    expect((await takeDownAYear(deleting({ year: 2026 }), deps)).status).toBe(401);
    expect(await store.list()).toHaveLength(1);
  });

  it.each([
    ['no year', {}],
    ['a year that is not a number', { year: '2026' }],
    ['a year that is not one', { year: 26 }],
  ])('answers 400 to %s, taking nothing', async (_case, body) => {
    const { store, deps, aSession } = takingDown(report());

    expect((await takeDownAYear(deleting(body, await aSession()), deps)).status).toBe(400);
    expect(await store.list()).toHaveLength(1);
  });
});
