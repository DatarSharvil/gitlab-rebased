import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storeHealth } from '../logging/health';
import type { Store } from '../serving/store';
import { aStore } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { alive, upFor } from './probing';

/** A store that is not there, which is the only thing a probe exists to tell a reader about. */
const unreachable = (): Store => ({ ...aStore(), reachable: () => Promise.reject(new Error('no store')) });

describe('the health check a probe reads', () => {
  let said: Record<string, unknown>[] = [];

  beforeEach(() => {
    said = writtenLines();
  });

  afterEach(() => vi.restoreAllMocks());

  it('writes the store stopping once, however many probes it fails, and why', async () => {
    const health = storeHealth();

    for (let probe = 0; probe < 10; probe++) await upFor(unreachable, health);

    expect(said).toEqual([
      expect.objectContaining({
        severity: 'ERROR',
        message: 'Store stopped answering',
        error_type: 'Error',
        error_message: 'no store',
      }),
    ]);
  });

  it('writes it answering again once, with how long it was out', async () => {
    let at = Date.parse('2027-01-02T03:04:05.000Z');
    const health = storeHealth(() => at);

    await upFor(unreachable, health);
    at += 90_500;
    await upFor(unreachable, health);
    await upFor(aStore, health);
    await upFor(aStore, health);

    expect(said.map(({ message }) => message)).toEqual(['Store stopped answering', 'Store answering again']);
    expect(said[1]).toMatchObject({ severity: 'INFO', seconds_out: 90.5 });
  });

  it('writes nothing where the store answered all along, a probe passing being the uninteresting case', async () => {
    await upFor(aStore, storeHealth());

    expect(said).toEqual([]);
  });

  it('names the variable where none was set, which is the failure nobody can see from outside', async () => {
    const named = (): Store => {
      throw new Error('No REBASED_DATABASE_URL and no RUNWAY_PG_USER_POSTGRES_PASSWORD_REBASED: …');
    };

    await upFor(named, storeHealth());

    expect(JSON.stringify(said)).toContain('REBASED_DATABASE_URL');
  });

  it('answers 200 where the store could be reached', async () => {
    expect((await upFor(aStore, storeHealth())).status).toBe(200);
  });

  it('answers 503 where it could not, so a probe fails rather than passing blind', async () => {
    expect((await upFor(unreachable, storeHealth())).status).toBe(503);
  });

  it('opens one per probe, so a store that could not be opened at all answers the next probe that can', async () => {
    let answering = false;
    const health = storeHealth();
    const open = (): Store => {
      if (!answering)
        throw new Error('No REBASED_DATABASE_URL: the store is a Postgres connection, needing one named.');
      return aStore();
    };

    expect((await upFor(open, health)).status).toBe(503);
    answering = true;
    expect((await upFor(open, health)).status).toBe(200);
  });

  it.each([
    ['could be reached', aStore],
    ['could not', unreachable],
  ])('is kept in no cache where the store %s, a kept answer telling a probe nothing', async (_case, open) => {
    expect((await upFor(open, storeHealth())).headers.get('cache-control')).toBe('no-store');
  });
});

describe('the check a liveness probe reads', () => {
  it('answers 200 while the process can answer at all, a store outage being no reason to restart it', () => {
    const answer = alive();

    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('no-store');
  });
});
