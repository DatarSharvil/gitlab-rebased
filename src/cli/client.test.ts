import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Connection, GitLabApiClient, type GitLabTransport } from './client';
import { errorChain, Logger } from './logger';
import { ApiRequestError, requestFailure } from './request_failure';
import { collectStrings } from './testing/collect_strings';
import { withoutRetryBackoff } from './testing/etl_harness';
import { type CapturedResponse, clientErrorFrom, partialResolutionResponse } from './testing/graphql_responses';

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

const tick = () => new Promise((done) => setImmediate(done));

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

/**
 * How busy the limiter was, which is what tells a run held up by the number of requests it makes
 * from one held up by work it did one thing at a time. A peak says a run touched the ceiling once;
 * a mean weighted by how long each level was held says whether it lived there.
 *
 * Held for a real interval rather than a faked one: the measure is of elapsed time, so a clock the
 * test moves by hand would only ever confirm the arithmetic it was moved to produce. Nothing here
 * asserts on how long that interval turned out to be, though — a timer fires when the machine gets
 * to it, and a first draft asserting 100ms of four 25ms sleeps went red on 99.81. What is asserted
 * is shape: requests let go together against requests let go one at a time, and the window the
 * limiter measured against the span the test timed on the same clock.
 */
describe('how occupied the limiter was', () => {
  const HELD_MS = 25;
  const OVERLAPPING = 4;

  /** A client whose requests all stay in flight until the test lets them go. */
  const holdingClient = () => {
    const inFlight: (() => void)[] = [];
    const client = clientWith(<T>(): Promise<T> => new Promise((resolve) => inFlight.push(() => resolve({} as T))));

    return {
      client,
      /** Holds whatever is in flight for a real interval, then lets all of it go at once. */
      release: async () => {
        await new Promise((done) => setTimeout(done, HELD_MS));
        for (const resolve of inFlight.splice(0)) {
          resolve();
        }
      },
    };
  };

  /** What the work took, off the clock the limiter reads, so neither reading can drift from it. */
  const spanOf = async (work: () => Promise<void>): Promise<number> => {
    const started = performance.now();
    await work();

    return performance.now() - started;
  };

  it('reports nothing for a client that has issued no request', () => {
    expect(clientWith(unusedRest).occupancy).toEqual({ mean: 0, elapsedMs: 0 });
  });

  it('reports a mean at the number of requests that overlapped', async () => {
    const { client, release } = holdingClient();

    const span = await spanOf(async () => {
      const requests = range(0, OVERLAPPING).map(() => client.fetchGql('query {}', {}));
      await release();
      await Promise.all(requests);
    });

    expect(client.occupancy.mean).toBeGreaterThan(OVERLAPPING - 0.5);
    expect(client.occupancy.mean).toBeLessThanOrEqual(OVERLAPPING);
    expect(client.occupancy.elapsedMs).toBeGreaterThan(span * 0.9);
    expect(client.occupancy.elapsedMs).toBeLessThanOrEqual(span);
  });

  // The same requests, the same total time under the limiter, and a mean of one — so the two runs
  // are told apart by this and not by a count, which is identical for both.
  it('reports a mean of one for the same requests issued one after another', async () => {
    const { client, release } = holdingClient();

    const span = await spanOf(async () => {
      for (const _ of range(0, OVERLAPPING)) {
        const request = client.fetchGql('query {}', {});
        await release();
        await request;
      }
    });

    expect(client.occupancy.mean).toBeGreaterThan(0.9);
    expect(client.occupancy.mean).toBeLessThanOrEqual(1);
    // Nearly the whole span rather than one hold of it, which is what makes the mean above a mean
    // of the run: a window covering only the last request would report one as readily.
    expect(client.occupancy.elapsedMs).toBeGreaterThan(span * 0.9);
    expect(client.occupancy.elapsedMs).toBeLessThanOrEqual(span);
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

// `drainConnection` is this, and the cases below could go through it — but the walk has five
// callers of its own, and a generator is only tested by driving it.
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
    ).rejects.toThrow(/The connection is not walkable/);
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

describe('drainConnection', () => {
  it('answers with every node of every page, in one array', async () => {
    const pages = [page([1, 2], true), page([3], false)];
    let requests = 0;

    const client = clientWith(<T>(): Promise<T> => Promise.resolve({ things: pages[requests++] } as T));

    const nodes = await client.drainConnection<NumberedResponse, Numbered>('query {}', {}, (r) => r.things);

    expect(nodes.map((node) => node.id)).toEqual([1, 2, 3]);
  });

  it('throws what the walk refused on, rather than answering with the pages it had', async () => {
    let requests = 0;
    const client = clientWith(<T>(): Promise<T> => {
      requests++;
      return Promise.resolve((requests === 1 ? { things: page([1, 2], true) } : { things: null }) as T);
    });

    await expect(
      client.drainConnection<{ things: Connection<Numbered> | null }, Numbered>('query {}', {}, (r) => r.things),
    ).rejects.toThrow(/vanished on page 2/);
  });
});

/**
 * A connection carried on a record's own query, which is the shape one document cannot walk: ten
 * records in a batch have ten cursors and the document has one. So the first page rides along, and
 * what is asserted here is that only a record which overflowed pays for anything more.
 */
describe('completeConnection', () => {
  const neverAsked = clientWith(<T>(): Promise<T> => Promise.reject(new Error('no request expected')));

  it('answers with the page it was given, and makes no request, when that page was the whole of it', async () => {
    const nodes = await neverAsked.completeConnection<NumberedResponse, Numbered>(
      page([1, 2], false),
      'query {}',
      {},
      (r) => r.things,
    );

    expect(nodes.map((node) => node.id)).toEqual([1, 2]);
  });

  it('walks on from the cursor that page ended at, rather than fetching it again', async () => {
    const seen: unknown[] = [];
    const client = clientWith(<T>(_query: string, variables: Record<string, unknown>): Promise<T> => {
      seen.push(variables.after);
      return Promise.resolve({ things: page([3], false) } as T);
    });

    const nodes = await client.completeConnection<NumberedResponse, Numbered>(
      page([1, 2], true, 'after-two'),
      'query {}',
      {},
      (r) => r.things,
    );

    expect(nodes.map((node) => node.id)).toEqual([1, 2, 3]);
    expect(seen).toEqual(['after-two']);
  });

  // The page numbers a refusal reports are the connection's, not the continuation's: the walk is
  // resuming something that already has a page one, and a message that said otherwise would send
  // somebody looking at the wrong request.
  it('counts the page it was given as page one when it refuses', async () => {
    const client = clientWith(<T>(): Promise<T> => Promise.resolve({ things: null } as T));

    await expect(
      client.completeConnection<{ things: Connection<Numbered> | null }, Numbered>(
        page([1], true, 'after-one'),
        'query {}',
        {},
        (r) => r.things,
      ),
    ).rejects.toThrow(/vanished on page 2/);
  });

  it('refuses a page that promises more and gives no cursor to follow', async () => {
    await expect(
      neverAsked.completeConnection<NumberedResponse, Numbered>(page([1], true, null), 'query {}', {}, (r) => r.things),
    ).rejects.toThrow(/cannot advance/);
  });
});

/**
 * Three connections of one merge request are three requests when each is walked on its own and one
 * when they are walked together, so what is asserted here is the request count as much as the
 * nodes: a leg that is done, and a leg the caller never asked for, both stop costing anything.
 */
describe('drainConnections', () => {
  interface Root {
    ones?: Connection<Numbered>;
    twos?: Connection<Numbered>;
  }

  const LEGS = {
    ones: { includeVariable: 'withOnes', cursorVariable: 'onesAfter', select: (root: Root) => root.ones },
    twos: { includeVariable: 'withTwos', cursorVariable: 'twosAfter', select: (root: Root) => root.twos },
  };

  /** The variables of every request made, so a round can be read back off what it asked for. */
  const drainingRounds = (rounds: Root[], variables: Record<string, unknown> = {}) => {
    const asked: Record<string, unknown>[] = [];
    const client = clientWith(<T>(_query: string, sent: Record<string, unknown>): Promise<T> => {
      asked.push(sent);
      return Promise.resolve({ root: rounds[asked.length - 1] } as T);
    });

    return {
      asked,
      drained: client.drainConnections('query {}', variables, (response: { root: Root }) => response.root, LEGS),
    };
  };

  it('takes one request for the page every leg fits in', async () => {
    const { asked, drained } = drainingRounds([{ ones: page([1], false), twos: page([2], false) }]);

    expect(await drained).toEqual({ ones: [{ id: 1 }], twos: [{ id: 2 }] });
    expect(asked).toHaveLength(1);
  });

  // The saving this is for: a leg that finished stops being selected, so the rounds a longer leg
  // still needs do not re-fetch it or pay for it.
  it('asks only for the legs that have another page', async () => {
    const { asked, drained } = drainingRounds([
      { ones: page([1], true, 'one-more'), twos: page([2], false) },
      { ones: page([3], false) },
    ]);

    expect(await drained).toEqual({ ones: [{ id: 1 }, { id: 3 }], twos: [{ id: 2 }] });
    expect(asked).toEqual([
      { withOnes: true, onesAfter: null, withTwos: true, twosAfter: null },
      { withOnes: true, onesAfter: 'one-more', withTwos: false, twosAfter: null },
    ]);
  });

  it('leaves a leg the caller turned off empty, and never asks for it', async () => {
    const { asked, drained } = drainingRounds([{ ones: page([1], false) }], { withTwos: false });

    expect(await drained).toEqual({ ones: [{ id: 1 }], twos: [] });
    expect(asked).toEqual([{ withOnes: true, onesAfter: null, withTwos: false, twosAfter: null }]);
  });

  it('makes no request at all when every leg is turned off', async () => {
    const { asked, drained } = drainingRounds([], { withOnes: false, withTwos: false });

    expect(await drained).toEqual({ ones: [], twos: [] });
    expect(asked).toEqual([]);
  });

  // A root a token may not read is one refusal for the record, where three separate walks counted
  // three. Every leg drains empty, which is what each of those walks answered with on its own.
  it('drains every leg empty when the root itself is absent', async () => {
    const client = clientWith(<T>(): Promise<T> => Promise.resolve({ root: null } as T));

    await expect(
      client.drainConnections('query {}', {}, (response: { root: Root | null }) => response.root, LEGS),
    ).resolves.toEqual({ ones: [], twos: [] });
  });

  it('names the leg whose connection vanished after a page promised more', async () => {
    const { drained } = drainingRounds([{ ones: page([1], true, 'one-more'), twos: page([2], false) }, {}]);

    await expect(drained).rejects.toThrow(/The ones connection vanished on page 2/);
  });

  it('names the leg that promised more and gave no cursor to follow', async () => {
    const { drained } = drainingRounds([{ ones: page([1], false), twos: page([2], true, null) }]);

    await expect(drained).rejects.toThrow(/The twos connection reported hasNextPage.*cannot advance/);
  });

  it('names the leg with no pageInfo, rather than passing its first page off as the whole leg', async () => {
    const { drained } = drainingRounds([{ ones: page([1], false), twos: { nodes: [{ id: 2 }] } as Connection<Numbered> }]); // prettier-ignore

    await expect(drained).rejects.toThrow(/The twos connection is not walkable/);
  });

  it('throws rather than looping when one leg never stops saying hasNextPage', async () => {
    let requests = 0;
    const client = clientWith(<T>(): Promise<T> => {
      requests++;
      return Promise.resolve({ root: { ones: page([requests], true, `cursor-${requests}`) } } as T);
    });

    await expect(
      client.drainConnections('query {}', { withTwos: false }, (response: { root: Root }) => response.root, LEGS),
    ).rejects.toThrow(/exceeded \d+ pages/);
    expect(requests).toBe(GitLabApiClient.MAX_PAGES);
  });
});

describe('a document the client will not send', () => {
  // `requestLabel` refuses a mutation, and `fetchGql` is `async` so that the refusal rejects
  // rather than throwing past the `Promise<T>` return type. That is the point here, so the call
  // is made once, on its own line: a synchronous throw fails the test before the await.
  it('rejects a mutation rather than throwing past its return type', async () => {
    const client = clientWith(<T>(): Promise<T> => Promise.resolve({} as T));

    const sending = client.fetchGql('mutation RotateToken($id: ID!) { rotate(id: $id) { errors } }', {});

    expect(sending).toBeInstanceOf(Promise);
    await expect(sending).rejects.toThrow(/RotateToken is a mutation/);
  });
});

describe('retry classification', () => {
  const attemptsFor = async (response: CapturedResponse): Promise<number> => {
    const failure = await requestFailure({ gql: clientErrorFrom(response) });
    let attempts = 0;
    const client = clientWith(() => {
      attempts++;
      return Promise.reject(failure);
    });

    await expect(client.fetchGql('query Probe { __typename }', {})).rejects.toThrow(/after \d+ attempts/);
    return attempts;
  };

  it('counts attempts from the failure, not from the text of the records fetched', async () => {
    expect(await attemptsFor(partialResolutionResponse('Newest twenty issues'))).toBe(1);
    expect(await attemptsFor(partialResolutionResponse('Fix the network timeout in the runner'))).toBe(1);
  });

  const attemptsRejecting = (error: unknown): Promise<number> =>
    withoutRetryBackoff(async () => {
      let attempts = 0;
      const client = clientWith(() => {
        attempts++;
        return Promise.reject(error);
      });

      await expect(client.fetchGql('query Probe { __typename }', {})).rejects.toThrow(/after \d+ attempts/);
      return attempts;
    });

  const statusError = (status: number): ApiRequestError =>
    new ApiRequestError(`Failed to fetch REST API: ${status}`, { status });

  // gitlab.com answers a plain GET with a 500 often enough to have killed two runs in ten minutes,
  // and it is the same statement timeout the GraphQL half of the instance reports as a 503. 520-524
  // is what a proxy in front of a self-managed instance emits for the same class.
  it.each([429, 500, 502, 503, 504, 520, 524])('spends every attempt on a %i', async (status) => {
    expect(await attemptsRejecting(statusError(status))).toBe(GitLabApiClient.MAX_ATTEMPTS);
  });

  // A refusal is an answer, so repeating the question cannot change it. 501 is the one 5xx here:
  // RFC 9110 makes it heuristically cacheable, which is the spec saying the condition is permanent.
  it.each([200, 401, 403, 404, 422, 501])('gives up after one attempt on a %i', async (status) => {
    expect(await attemptsRejecting(statusError(status))).toBe(1);
  });

  // Measured against Node's fetch: a reset socket, a refused connection and a DNS failure all
  // arrive as the bare message `fetch failed`, with the reason only on `cause.code`. Classifying
  // on the message read every one of them as terminal and lost the whole run to a dropped socket.
  const transportFailure = (code: string): TypeError =>
    Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(code), { code }) });

  it.each([
    ['a reset socket', transportFailure('ECONNRESET')],
    ['a refused connection', transportFailure('ECONNREFUSED')],
    ['a DNS failure', transportFailure('ENOTFOUND')],
    ['a socket the peer closed', transportFailure('UND_ERR_SOCKET')],
    [
      'the request timeout',
      Object.assign(new Error('The operation was aborted due to timeout'), {
        name: 'TimeoutError',
      }),
    ],
  ])('spends every attempt on %s', async (_case, error) => {
    expect(await attemptsRejecting(error)).toBe(GitLabApiClient.MAX_ATTEMPTS);
  });

  // The rate-limit delay is observable only as the moment the next attempt happens. Jitter adds up
  // to a second, so the step below clears the base delay outright and falls well short of five.
  const attemptsWithin = async (error: unknown, elapsedMs: number): Promise<number> => {
    vi.useFakeTimers();
    try {
      let attempts = 0;
      const client = clientWith(() => {
        attempts++;
        return Promise.reject(error);
      });

      const running = client.fetchGql('query Probe { __typename }', {}).catch(() => undefined);
      await vi.advanceTimersByTimeAsync(elapsedMs);
      const withinWindow = attempts;

      await vi.advanceTimersByTimeAsync(GitLabApiClient.MAX_DELAY_MS * GitLabApiClient.MAX_ATTEMPTS);
      await running;
      return withinWindow;
    } finally {
      vi.useRealTimers();
    }
  };

  it('waits five times as long before retrying the status that means slow down', async () => {
    const step = GitLabApiClient.BASE_DELAY_MS * 2;

    expect(await attemptsWithin(statusError(500), step)).toBe(2);
    expect(await attemptsWithin(statusError(429), step)).toBe(1);
  });
});

describe('fetchRestIfReachable', () => {
  const restRejecting = (error: unknown) =>
    new GitLabApiClient('test-token', 'https://gitlab.example.com', new SilentLogger(), {
      gql: () => Promise.reject(new Error('no GraphQL call expected')),
      rest: () => Promise.reject(error),
    });

  const statusError = (status: number): ApiRequestError =>
    new ApiRequestError(`Failed to fetch REST API: ${status}`, { status });

  const projectUrl = 'https://gitlab.example.com/api/v4/projects/closed-group%2Fclosed-project';

  it.each([
    [403, { refused: 1, notFound: 0, absent: 0 }],
    [404, { refused: 0, notFound: 1, absent: 0 }],
  ])('answers undefined on a %i, and counts it', async (status, counts) => {
    const client = restRejecting(statusError(status));

    await expect(client.fetchRestIfReachable(projectUrl)).resolves.toBeUndefined();
    expect(client.unreachable.drain()).toEqual(counts);
  });

  // The whole point of not catching by breadth: a project that could not be read *this time* is
  // not a project with no data, and the run that reads it as one publishes a redaction it invented.
  it.each([401, 422, 500, 501, 503])('throws on a %i rather than reading it as no data', async (status) => {
    const client = restRejecting(statusError(status));

    await withoutRetryBackoff(() =>
      expect(client.fetchRestIfReachable(projectUrl)).rejects.toThrow(/after \d+ attempts/),
    );
    expect(client.unreachable.drain()).toEqual({ refused: 0, notFound: 0, absent: 0 });
  });

  // No response is not a refusal. `#fetch` spends every attempt on it and then throws, and the
  // status it never got is what tells this apart from a 403.
  it('throws when there was no response to read a status from', async () => {
    const client = restRejecting(new TypeError('fetch failed'));

    await withoutRetryBackoff(() =>
      expect(client.fetchRestIfReachable(projectUrl)).rejects.toThrow(/after \d+ attempts/),
    );
  });

  it('answers the body on a success, and counts nothing', async () => {
    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', new SilentLogger(), {
      gql: () => Promise.reject(new Error('no GraphQL call expected')),
      rest: <T>() => Promise.resolve({ visibility: 'public' } as T),
    });

    await expect(client.fetchRestIfReachable(projectUrl)).resolves.toEqual({ visibility: 'public' });
    expect(client.unreachable.drain()).toEqual({ refused: 0, notFound: 0, absent: 0 });
  });
});

describe('the client the CLI actually builds', () => {
  const gitlabResponds = (response: CapturedResponse) =>
    vi.fn(() =>
      Promise.resolve(
        new Response(response.body, {
          status: response.status,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('redacts on the transport it builds for itself, not only on the injected one', async () => {
    const response = partialResolutionResponse('Investigate the acquisition timeline');
    const fetchStub = gitlabResponds(response);
    vi.stubGlobal('fetch', fetchStub);

    const client = new GitLabApiClient('glpat-notarealtoken', 'https://gitlab.example.com', new SilentLogger());

    const error = await client
      .fetchGql('query IssuesAsAuthor($username: String!) { issues(authorUsername: $username) { count } }', {
        username: 'someone',
      })
      .then(() => new Error('the request should have failed'))
      .catch((caught: unknown) => caught);

    expect(fetchStub).toHaveBeenCalledOnce();
    for (const line of errorChain(error)) {
      for (const value of collectStrings(response.data)) {
        expect(line).not.toContain(value);
      }
      expect(line).not.toContain('glpat-notarealtoken');
      expect(line).not.toContain('"body"');
    }
    expect(errorChain(error)).toEqual([
      'Failed to fetch GQL (IssuesAsAuthor) after 1 attempts',
      "  caused by: The resource that you are attempting to access does not exist or you don't have permission to perform this action",
    ]);
  });

  // The transport failures above are fabricated, so one case comes from undici instead: nothing
  // listens on port 1, and what it throws is the bare `fetch failed` that carries no status and
  // names its reason only on `cause.code`.
  it('retries a connection it could not make, which undici reports with no status at all', async () => {
    const client = new GitLabApiClient('glpat-notarealtoken', 'http://127.0.0.1:1', new SilentLogger());

    const error = await withoutRetryBackoff(() =>
      client.fetchRest('http://127.0.0.1:1/api/v4/user').catch((caught: unknown) => caught),
    );

    expect(errorChain(error).slice(0, 2)).toEqual([
      `Failed to fetch REST /user after ${GitLabApiClient.MAX_ATTEMPTS} attempts`,
      '  caused by: fetch failed',
    ]);
  });

  const restResponds = (status: number, body: string, headers: Record<string, string>, statusText = 'Forbidden') =>
    vi.fn(() => Promise.resolve(new Response(body, { status, statusText, headers })));

  const restChain = async (url: string, respond: ReturnType<typeof restResponds>): Promise<string[]> => {
    vi.stubGlobal('fetch', respond);
    const client = new GitLabApiClient('glpat-notarealtoken', 'https://gitlab.example.com', new SilentLogger());
    return errorChain(await client.fetchRest(url).catch((caught: unknown) => caught));
  };

  // The shape a granular refusal arrives in, from the one that ended an end-to-end run: an error
  // code, and a description naming the permission. Only that permission is this route's rather than
  // the recorded one's, because the route the refusal was recorded on is no longer one the CLI can
  // build. What the assertion is about is the cause reaching the log and the project path not.
  const GRANULAR_REFUSAL = JSON.stringify({
    error: 'insufficient_granular_scope',
    error_description:
      'Access denied: This operation requires a fine-grained personal access token with the following project permissions: [Merge request: Read].',
  });

  it('names the route and what the server said, without naming the project', async () => {
    const chain = await restChain(
      'https://gitlab.example.com/api/v4/projects/closed-group%2Fclosed-project/merge_requests/2287102464/related_issues',
      restResponds(403, GRANULAR_REFUSAL, {
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(GRANULAR_REFUSAL)),
      }),
    );

    expect(chain).toEqual([
      'Failed to fetch REST /projects/:project/merge_requests/:mergeRequest/related_issues after 1 attempts',
      '  caused by: 403 Forbidden — Access denied: This operation requires a fine-grained personal access token with the following project permissions: [Merge request: Read]. [insufficient_granular_scope]',
    ]);

    for (const line of chain) {
      expect(line).not.toContain('closed-group');
      expect(line).not.toContain('closed-project');
      expect(line).not.toContain('2287102464');
    }
  });
});
