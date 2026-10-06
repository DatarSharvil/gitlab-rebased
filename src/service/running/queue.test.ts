import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabTransport } from '~/cli/client';
import { ApiRequestError } from '~/cli/run/request_failure';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { WORLD } from '~/cli/testing/world';
import { EVERY_SET } from '../gather/gathering';
import { aStore } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { aRunQueue, type RunState, runsAtOnce } from './queue';

const OF = { username: WORLD.username, instanceUrl: WORLD.instanceUrl, year: WORLD.year };

const SESSIONS = ['one-session', 'another', 'a-third'];

const held = () => {
  let open = (): void => undefined;
  const gate = new Promise<void>((opened) => {
    open = opened;
  });
  const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
  const transport: GitLabTransport = {
    gql: (query, variables, signal) => gate.then(() => double.gql(query, variables, signal)),
    rest: (url, signal, auth) => gate.then(() => double.rest(url, signal, auth)),
  };

  return { open, transport };
};

const refused = () => Promise.reject(new ApiRequestError('Refused', { status: 403 }));

beforeEach(() => {
  writtenLines();
});

describe('the run queue', () => {
  it('runs no more than it is told at once, keeps every run from when it is queued, and stores each', async () => {
    const { open, transport } = held();
    const store = aStore();
    const queue = aRunQueue(transport, store, runsAtOnce({ REBASED_SERVER_RUNS_AT_ONCE: '2' }));

    for (const by of SESSIONS) await queue.ask(OF, by);

    expect(SESSIONS.map((by) => queue.stateOf(by))).toEqual([
      { state: 'running', sets: 0, of: EVERY_SET },
      { state: 'running', sets: 0, of: EVERY_SET },
      { state: 'queued', position: 1 },
    ]);
    expect(await store.runs()).toHaveLength(SESSIONS.length);
    open();
    const stored: RunState = { state: 'stored', at: `/${OF.username}/${OF.year}` };

    for (const by of SESSIONS) await vi.waitFor(() => expect(queue.stateOf(by)).toEqual(stored));
    expect((await store.find(OF.username, String(OF.year)))?.report).toMatchObject({
      run_capabilities: { privateWork: false },
    });
  });

  it.each([
    ['unset', undefined],
    ['not a positive integer', '2.5'],
  ])('runs 10 at once where REBASED_SERVER_RUNS_AT_ONCE is %s', (_case, set) => {
    expect(runsAtOnce({ REBASED_SERVER_RUNS_AT_ONCE: set })).toBe(10);
  });

  it('hands a session back the run it has going, rather than queueing another', async () => {
    const store = aStore();
    const queue = aRunQueue(held().transport, store, 1);

    await queue.ask(OF, SESSIONS[0]);

    expect(await queue.ask(OF, SESSIONS[0])).toEqual({ state: 'running', sets: 0, of: EVERY_SET });
    expect(await store.runs()).toHaveLength(1);
  });

  it('records a run the instance refused as stopped', async () => {
    const queue = aRunQueue({ gql: refused, rest: refused }, aStore(), 1);

    await queue.ask(OF, SESSIONS[0]);
    await vi.waitFor(() => expect(queue.stateOf(SESSIONS[0])).toEqual({ state: 'stopped' }));
  });
});
