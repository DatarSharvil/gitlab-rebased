import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sessions } from '../serving/store';
import { aStore } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { LAPSES_EVERY_MS, sessionsLapsed } from './lapsing';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const lasting = (ms: number) => ({ accessToken: 'a-token', expiresAt: NOW + ms });

describe('sessions whose lifetime has passed, with nobody signing in', () => {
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

  it('are let go of as the service starts', async () => {
    const store = aStore();
    const lapsed = await store.open(lasting(0));
    const kept = await store.open(lasting(LAPSES_EVERY_MS));

    await sessionsLapsed(() => store);

    expect(await store.end(lapsed, NOW - 1)).toBeUndefined();
    expect(await store.end(kept, NOW - 1)).toEqual(lasting(LAPSES_EVERY_MS));
  });

  it('are let go of within ten minutes of lapsing, however long the service has run', async () => {
    const store = aStore();

    await sessionsLapsed(() => store);
    const reference = await store.open(lasting(1));

    await vi.advanceTimersByTimeAsync(LAPSES_EVERY_MS);
    expect(await store.end(reference, NOW)).toBeUndefined();
  });

  it('are asked about again ten minutes after the store failed, which is written once', async () => {
    const lapse = vi.fn<Sessions['lapse']>().mockRejectedValueOnce(new Error('the store went away'));

    await sessionsLapsed(() => ({ lapse }));
    await vi.advanceTimersByTimeAsync(LAPSES_EVERY_MS);

    expect(lapse).toHaveBeenCalledTimes(2);
    expect(lapse).toHaveBeenLastCalledWith(NOW + LAPSES_EVERY_MS);
    expect(written.map(({ message }) => message)).toEqual(['Store stopped answering']);
  });

  it('are asked about again ten minutes on while the store has not answered the last', async () => {
    const lapse = vi.fn<Sessions['lapse']>(() => new Promise(() => undefined));

    void sessionsLapsed(() => ({ lapse }));
    await vi.advanceTimersByTimeAsync(LAPSES_EVERY_MS);

    expect(lapse).toHaveBeenCalledTimes(2);
  });

  it('are swept on a timer that keeps no process alive', async () => {
    const unref = vi.fn();
    vi.spyOn(globalThis, 'setTimeout').mockReturnValue({ unref } as unknown as NodeJS.Timeout);

    await sessionsLapsed(() => aStore());

    expect(unref).toHaveBeenCalledOnce();
  });
});
