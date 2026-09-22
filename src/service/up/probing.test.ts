import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '~/cli/run/logger';
import type { Store } from '../serving/store';
import { aStore } from '../testing/memoryStore';
import { upFor } from './probing';

/** A store that is not there, which is the only thing a probe exists to tell a reader about. */
const unreachable = (): Store => ({ ...aStore(), reachable: () => Promise.reject(new Error('no store')) });

describe('the health check a probe reads', () => {
  const said: string[] = [];

  beforeEach(() => {
    said.length = 0;
    vi.spyOn(logger, 'error').mockImplementation((line) => void said.push(line));
  });

  afterEach(() => vi.restoreAllMocks());

  it('says why it refused, a 503 on its own telling whoever reads the logs nothing', async () => {
    await upFor(unreachable);

    expect(said.join(' ')).toContain('no store');
  });

  it('says nothing where the store answered, a probe passing being the uninteresting case', async () => {
    await upFor(aStore);

    expect(said).toEqual([]);
  });

  it('names the variable where none was set, which is the failure nobody can see from outside', async () => {
    const named = (): Store => {
      throw new Error('No REBASED_DATABASE_URL and no RUNWAY_PG_USER_POSTGRES_PASSWORD_REBASED: …');
    };

    await upFor(named);

    expect(said.join(' ')).toContain('REBASED_DATABASE_URL');
  });

  it('answers 200 where the store could be reached', async () => {
    expect((await upFor(aStore)).status).toBe(200);
  });

  it('answers 503 where it could not, so a probe fails rather than passing blind', async () => {
    expect((await upFor(unreachable)).status).toBe(503);
  });

  it('opens one per probe, so a store that could not be opened at all answers the next probe that can', async () => {
    let answering = false;
    const open = (): Store => {
      if (!answering)
        throw new Error('No REBASED_DATABASE_URL: the store is a Postgres connection, needing one named.');
      return aStore();
    };

    expect((await upFor(open)).status).toBe(503);
    answering = true;
    expect((await upFor(open)).status).toBe(200);
  });

  it.each([
    ['could be reached', aStore],
    ['could not', unreachable],
  ])('is kept in no cache where the store %s, a kept answer telling a probe nothing', async (_case, open) => {
    expect((await upFor(open)).headers.get('cache-control')).toBe('no-store');
  });
});
