import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GatherRun, Store } from '../serving/store';
import { aStore, EVERY_RUN } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { FORGETS_EVERY_MS, KEPT_FOR_MS, runsForgotten } from './forgetting';

const NOW = Date.parse('2027-03-02T03:04:05.000Z');

const run = (id: string, endedAt: number): GatherRun => ({
  id,
  username: 'alice',
  year: '2026',
  instanceUrl: 'https://gitlab.example.com',
  startedAt: new Date(endedAt - 60_000).toISOString(),
  sets: 0,
  endedAt: new Date(endedAt).toISOString(),
});

describe('server runs past how long one is kept', () => {
  let written: Record<string, unknown>[] = [];

  beforeEach(() => {
    written = writtenLines();
    vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout'] });
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('are forgotten 30 days after they ended, as the service starts', async () => {
    const store = aStore();

    await store.keep(run('old', NOW - KEPT_FOR_MS - 1));
    await store.keep(run('kept', NOW - KEPT_FOR_MS + 1));
    await runsForgotten(() => store);

    expect(KEPT_FOR_MS).toBe(30 * 86_400_000);
    expect((await store.runs(EVERY_RUN)).map(({ id }) => id)).toEqual(['kept']);
  });

  it('are forgotten within an hour of turning 30 days old, however long the service has run', async () => {
    const store = aStore();

    await runsForgotten(() => store);
    await store.keep(run('turning', NOW - KEPT_FOR_MS + 1));
    await vi.advanceTimersByTimeAsync(FORGETS_EVERY_MS);

    expect(FORGETS_EVERY_MS).toBe(3_600_000);
    expect(await store.runs(EVERY_RUN)).toEqual([]);
  });

  it('are asked about again an hour after the store failed, which is written once', async () => {
    const forgetRuns = vi.fn<Store['forgetRuns']>().mockRejectedValueOnce(new Error('the store went away'));

    await runsForgotten(() => ({ forgetRuns, closeSeasons: async () => undefined }));
    await vi.advanceTimersByTimeAsync(FORGETS_EVERY_MS);

    expect(forgetRuns).toHaveBeenCalledTimes(2);
    expect(forgetRuns).toHaveBeenLastCalledWith(NOW + FORGETS_EVERY_MS - KEPT_FOR_MS);
    expect(written.map(({ message }) => message)).toEqual(['Store stopped answering']);
  });

  it('go with the people of a season, folded into its totals within an hour of it having ended 30 days before', async () => {
    const store = aStore();
    const late = () => store.came('gid://gitlab/User/1', 'signed in', Date.parse('2027-01-31T00:00:00.000Z'));

    await late();
    await runsForgotten(() => store);
    await vi.advanceTimersByTimeAsync(20 * FORGETS_EVERY_MS);
    await late();
    expect(await store.season(2026)).toMatchObject({ signedIn: 1 });

    await vi.advanceTimersByTimeAsync(FORGETS_EVERY_MS);
    await late();
    expect(await store.season(2026)).toMatchObject({ signedIn: 2 });
  });

  it('are swept on a timer that keeps no process alive', async () => {
    const unref = vi.fn();
    vi.spyOn(globalThis, 'setTimeout').mockReturnValue({ unref } as unknown as NodeJS.Timeout);

    await runsForgotten(() => aStore());

    expect(unref).toHaveBeenCalledOnce();
  });
});
