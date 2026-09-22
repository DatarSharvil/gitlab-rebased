import { describe, expect, it } from 'vitest';
import type { Store } from '../serving/store';
import { aStore } from '../testing/memoryStore';
import { upFor } from './up';

/** A store that is not there, which is the only thing a probe exists to tell a reader about. */
const unreachable = (): Store => ({ ...aStore(), reachable: () => Promise.reject(new Error('no store')) });

/** What `theStore` does where nothing named a connection: a probe is the one reader that must survive it. */
const namingNoConnection = (): Store => {
  throw new Error('No REBASED_DATABASE_URL: the store is a Postgres connection, and needs one named.');
};

describe('the health check a probe reads', () => {
  it('answers 200 where the store could be reached', async () => {
    expect((await upFor(aStore)).status).toBe(200);
  });

  it('answers 503 where it could not, so a probe fails rather than passing blind', async () => {
    expect((await upFor(unreachable)).status).toBe(503);
  });

  it('answers 503 where opening one threw, rather than failing the request itself', async () => {
    expect((await upFor(namingNoConnection)).status).toBe(503);
  });

  it('asks the store itself rather than reading a report to mean something else', async () => {
    const asked: string[] = [];
    const watching = (): Store => ({ ...aStore(), reachable: async () => void asked.push('reachable') });

    await upFor(watching);

    expect(asked).toEqual(['reachable']);
  });

  it('opens one per probe, so a store that comes back answers the next one', async () => {
    let answering = false;
    const open = (): Store => {
      if (!answering) throw new Error('not yet');
      return aStore();
    };

    expect((await upFor(open)).status).toBe(503);
    answering = true;
    expect((await upFor(open)).status).toBe(200);
  });

  it.each([
    ['could be reached', aStore],
    ['could not', unreachable],
    ['could not be opened at all', namingNoConnection],
  ])('is kept in no cache where the store %s, a kept answer telling a probe nothing', async (_case, open) => {
    expect((await upFor(open)).headers.get('cache-control')).toBe('no-store');
  });
});
