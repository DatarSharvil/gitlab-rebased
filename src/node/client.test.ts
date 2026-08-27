import { describe, expect, it } from 'vitest';
import { type Connection, GitLabApiClient, type GitLabTransport } from './client';
import { Logger } from './logger';

class SilentLogger extends Logger {
  override info(): void {}
  override success(): void {}
  override warning(): void {}
  override error(): void {}
  override debug(): void {}
  override safe(): void {}
  override pastel(): void {}
}

const unusedRest = () => Promise.reject(new Error('no REST call expected'));

const clientWith = (gql: GitLabTransport['gql']) =>
  new GitLabApiClient('test-token', 'https://gitlab.example.com', new SilentLogger(), { gql, rest: unusedRest });

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('request concurrency', () => {
  it(`never has more than ${GitLabApiClient.CONCURRENCY} requests in flight`, async () => {
    const TASKS = 100;
    let inFlight = 0;
    let peak = 0;
    let completed = 0;
    const running: (() => void)[] = [];

    const client = clientWith(<T>(): Promise<T> => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      return new Promise<T>((resolve) => {
        running.push(() => {
          inFlight--;
          resolve({} as T);
        });
      });
    });

    const requests: Promise<unknown>[] = [];
    const fire = () =>
      requests.push(
        client.fetchGql('query {}', {}).then(() => {
          completed++;
        }),
      );
    const finishOne = () => running.shift()?.();

    // Half the callers arrive together; the rest arrive in the window between a slot being
    // released and the waiter it was released for resuming, which is where a slot can be
    // handed out twice.
    for (let i = 0; i < TASKS / 2; i++) {
      fire();
    }
    for (let i = 0; i < TASKS / 2; i++) {
      finishOne();
      fire();
      await tick();
    }
    while (completed < TASKS) {
      finishOne();
      await tick();
    }

    await Promise.all(requests);

    expect(peak).toBe(GitLabApiClient.CONCURRENCY);
  });
});

interface Numbered {
  id: number;
}

interface NumberedResponse {
  things: Connection<Numbered>;
}

const page = (ids: number[], hasNextPage: boolean, endCursor: string | null = 'cursor'): Connection<Numbered> => ({
  nodes: ids.map((id) => ({ id })),
  pageInfo: { hasNextPage, endCursor },
});

const range = (from: number, count: number) => Array.from({ length: count }, (_, index) => from + index);

const collect = async <T>(walk: AsyncGenerator<T>): Promise<T[]> => {
  const collected: T[] = [];
  for await (const node of walk) {
    collected.push(node);
  }
  return collected;
};

describe('walkConnection', () => {
  it('walks every page and stops on hasNextPage: false', async () => {
    const pages = [page(range(1, 100), true), page(range(101, 100), true), page(range(201, 97), false)];
    const seen: unknown[] = [];

    const client = clientWith(<T>(_query: string, variables: Record<string, unknown>): Promise<T> => {
      seen.push(variables.after);
      return Promise.resolve({ things: pages[seen.length - 1] } as T);
    });

    const nodes = await collect(client.walkConnection<NumberedResponse, Numbered>('query {}', {}, (r) => r.things));

    expect(nodes.map((node) => node.id)).toEqual(range(1, 297));
    expect(seen).toEqual([null, 'cursor', 'cursor']);
  });

  it('throws on a response with no pageInfo, rather than passing page one off as the whole connection', async () => {
    const client = clientWith(<T>(): Promise<T> => Promise.resolve({ things: { nodes: [{ id: 1 }] } } as T));

    await expect(
      collect(client.walkConnection<NumberedResponse, Numbered>('query {}', {}, (r) => r.things)),
    ).rejects.toThrow(/not walkable/);
  });

  it('throws rather than looping when the server never stops saying hasNextPage', async () => {
    let requests = 0;
    const client = clientWith(<T>(): Promise<T> => {
      requests++;
      return Promise.resolve({ things: page([requests], true, `cursor-${requests}`) } as T);
    });

    await expect(
      collect(client.walkConnection<NumberedResponse, Numbered>('query {}', {}, (r) => r.things)),
    ).rejects.toThrow(/exceeded \d+ pages/);
    expect(requests).toBe(GitLabApiClient.MAX_PAGES);
  });

  it('yields nothing when the connection is absent on the first page, which the schema allows', async () => {
    const client = clientWith(<T>(): Promise<T> => Promise.resolve({ things: null } as T));

    const nodes = await collect(
      client.walkConnection<{ things: Connection<Numbered> | null }, Numbered>('query {}', {}, (r) => r.things),
    );

    expect(nodes).toEqual([]);
  });

  it('throws when the connection is absent on a later page, which contradicts the page before it', async () => {
    let requests = 0;
    const client = clientWith(<T>(): Promise<T> => {
      requests++;
      return Promise.resolve((requests === 1 ? { things: page([1, 2], true) } : { things: null }) as T);
    });

    await expect(
      collect(
        client.walkConnection<{ things: Connection<Numbered> | null }, Numbered>('query {}', {}, (r) => r.things),
      ),
    ).rejects.toThrow(/vanished on page 2/);
  });

  it('throws when a page promises more but gives no cursor to follow, rather than refetching page one', async () => {
    const client = clientWith(<T>(): Promise<T> => Promise.resolve({ things: page([1], true, null) } as T));

    await expect(
      collect(client.walkConnection<NumberedResponse, Numbered>('query {}', {}, (r) => r.things)),
    ).rejects.toThrow(/cannot advance/);
  });
});
