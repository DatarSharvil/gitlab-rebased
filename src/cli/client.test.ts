import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Connection, GitLabApiClient, type GitLabTransport, httpTransport, timedOut } from './client';
import { errorChain } from './run/logger';
import { ApiRequestError, LimitTooLong, requestFailure } from './run/request_failure';
import { collectStrings } from './testing/collect_strings';
import { ASKS_NOTHING, withoutRetryBackoff } from './testing/etl_harness';
import {
  type CapturedResponse,
  clientErrorFrom,
  partialResolutionResponse,
  timeoutErrors,
  timeoutResponse,
} from './testing/graphql_responses';
import { silentLogger } from './testing/silent_logger';

const clientWith = (gql: GitLabTransport['gql']) => new GitLabApiClient(silentLogger(), { ...ASKS_NOTHING, gql });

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

describe('how occupied the limiter was', () => {
  const HELD_MS = 25;
  const OVERLAPPING = 4;

  const holdingClient = () => {
    const inFlight: (() => void)[] = [];
    const client = clientWith(<T>(): Promise<T> => new Promise((resolve) => inFlight.push(() => resolve({} as T))));

    return {
      client,
      release: async () => {
        await new Promise((done) => setTimeout(done, HELD_MS));
        for (const resolve of inFlight.splice(0)) {
          resolve();
        }
      },
    };
  };

  const spanOf = async (work: () => Promise<void>): Promise<number> => {
    const started = performance.now();
    await work();

    return performance.now() - started;
  };

  it('reports nothing for a client that has issued no request', () => {
    expect(clientWith(ASKS_NOTHING.gql).occupancy).toEqual({ mean: 0, elapsedMs: 0 });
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

  const timingOutOver = (largest: number, total: number) => {
    const asked: { first: unknown; after: unknown }[] = [];
    const client = clientWith(<T>(_query: string, variables: Record<string, unknown>): Promise<T> => {
      const first = Number(variables.first);
      asked.push({ first: variables.first, after: variables.after });
      if (first > largest) {
        return requestFailure({ gql: clientErrorFrom(timeoutResponse('MergeRequest.pipelines')) }).then((failure) =>
          Promise.reject(failure),
        );
      }
      const from = typeof variables.after === 'string' ? Number(variables.after) : 0;
      const to = Math.min(from + first, total);
      return Promise.resolve({ things: page(range(from + 1, to - from), to < total, String(to)) } as T);
    });

    return { client, asked };
  };

  it('asks again at half the page where GitLab times out, and walks on at the page it was answered at', async () => {
    const { client, asked } = timingOutOver(30, 70);

    const nodes = await collect(
      client.walkConnection<NumberedResponse, Numbered>('query MRPipelines { x }', {}, (r) => r.things, 100),
    );

    expect(nodes.map((node) => node.id)).toEqual(range(1, 70));
    expect(asked).toEqual([
      { first: 100, after: null },
      { first: 50, after: null },
      { first: 25, after: null },
      { first: 25, after: '25' },
      { first: 25, after: '50' },
    ]);
  });

  it('stops, naming the query, where GitLab times out on a page of one', async () => {
    const { client, asked } = timingOutOver(0, 70);

    const thrown: unknown = await collect(
      client.walkConnection<NumberedResponse, Numbered>('query MRPipelines { x }', {}, (r) => r.things, 4),
    ).catch((error) => error);

    expect(asked.map(({ first }) => first)).toEqual([4, 2, 1]);
    expect(timedOut(thrown)).toBe(true);
    expect(errorChain(thrown)[0]).toBe('GitLab timed out answering GQL (MRPipelines)');
  });
});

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

describe('a document the client will not send', () => {
  it('rejects a mutation rather than throwing past its return type', async () => {
    const client = clientWith(<T>(): Promise<T> => Promise.resolve({} as T));

    const sending = client.fetchGql('mutation RotateToken($id: ID!) { rotate(id: $id) { errors } }', {});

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

  // One statement timeout arrives as 500 or 503; 520-524 are a proxy's version of it.
  it.each([500, 502, 503, 504, 520, 524])('spends every attempt on a %i', async (status) => {
    expect(await attemptsRejecting(statusError(status))).toBe(GitLabApiClient.MAX_ATTEMPTS);
  });

  it('asks once on a 429, leaving the wait to the pause it is sent through', async () => {
    expect(await attemptsRejecting(statusError(429))).toBe(1);
  });

  // 501 is the one 5xx here: RFC 9110 makes the condition permanent.
  it.each([200, 401, 403, 404, 422, 501])('gives up after one attempt on a %i', async (status) => {
    expect(await attemptsRejecting(statusError(status))).toBe(1);
  });

  it('gives up after one attempt on a rate limit that asks for longer than a run waits', async () => {
    expect(await attemptsRejecting(new LimitTooLong(2 * 3_600_000, 3_600_000))).toBe(1);
  });

  // All arrive as the bare `fetch failed`, reason only on `cause.code`.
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

      await vi.advanceTimersByTimeAsync(GitLabApiClient.MAX_RETRY_AFTER_MS * GitLabApiClient.MAX_ATTEMPTS);
      await running;
      return withinWindow;
    } finally {
      vi.useRealTimers();
    }
  };

  it('takes an answer GitLab ran out of time on for a timeout, asked once, and not for a refusal', async () => {
    const failure = await requestFailure({
      gql: clientErrorFrom(timeoutResponse('MergeRequest.pipelines', 'MergeRequest.pipelines')),
    });
    let attempts = 0;
    const client = clientWith(() => {
      attempts++;
      return Promise.reject(failure);
    });

    const thrown: unknown = await client.fetchGql('query GetMRActivity { __typename }', {}).catch((error) => error);

    expect(timedOut(thrown)).toBe(true);
    expect(attempts).toBe(1);
    expect(errorChain(thrown)[0]).toBe('GitLab timed out answering GQL (GetMRActivity)');
  });

  it('takes an answer carrying any error beside its timeouts for a refusal', async () => {
    const { errors = [] } = partialResolutionResponse('Newest twenty issues');
    const failure = await requestFailure({
      gql: clientErrorFrom({ status: 200, body: '', errors: [...timeoutErrors('MergeRequest.pipelines'), ...errors] }),
    });
    const client = clientWith(() => Promise.reject(failure));

    const thrown: unknown = await client.fetchGql('query GetMRActivity { __typename }', {}).catch((error) => error);

    expect(timedOut(thrown)).toBe(false);
  });

  it('retries a failure whose Retry-After asks for an hour within a minute, the hour being a pause’s to wait', async () => {
    const unavailable = new ApiRequestError('503 Service Unavailable', { status: 503, retryAfterMs: 3_600_000 });

    expect(await attemptsWithin(unavailable, GitLabApiClient.MAX_RETRY_AFTER_MS)).toBe(2);
  });
});

describe('fetchRestIfReachable', () => {
  const restRejecting = (error: unknown) =>
    new GitLabApiClient(silentLogger(), { ...ASKS_NOTHING, rest: () => Promise.reject(error) });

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

  it.each([401, 422, 500, 501, 503])('throws on a %i rather than reading it as no data', async (status) => {
    const client = restRejecting(statusError(status));

    await withoutRetryBackoff(() =>
      expect(client.fetchRestIfReachable(projectUrl)).rejects.toThrow(/after \d+ attempts/),
    );
    expect(client.unreachable.drain()).toEqual({ refused: 0, notFound: 0, absent: 0 });
  });

  it('throws when there was no response to read a status from', async () => {
    const client = restRejecting(new TypeError('fetch failed'));

    await withoutRetryBackoff(() =>
      expect(client.fetchRestIfReachable(projectUrl)).rejects.toThrow(/after \d+ attempts/),
    );
  });
});

describe('the client the CLI actually builds', () => {
  const overHttp = () =>
    new GitLabApiClient(silentLogger(), httpTransport('glpat-notarealtoken', 'https://gitlab.example.com'));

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

  it('redacts on the HTTP transport, not only on an injected one', async () => {
    const response = partialResolutionResponse('Investigate the acquisition timeline');
    const fetchStub = gitlabResponds(response);
    vi.stubGlobal('fetch', fetchStub);

    const client = overHttp();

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

  it('carries the token in the header the route it asks reads', async () => {
    const answering = vi.fn((_url: string, _init: RequestInit) =>
      Promise.resolve(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })),
    );
    vi.stubGlobal('fetch', answering);

    const client = overHttp();
    await client.fetchRest('https://gitlab.example.com/api/v4/user');
    await client.fetchRest('https://gitlab.example.com/oauth/token/info', 'bearer');

    expect(answering.mock.calls.map(([, init]) => init.headers)).toEqual([
      { 'PRIVATE-TOKEN': 'glpat-notarealtoken' },
      { Authorization: 'Bearer glpat-notarealtoken' },
    ]);
  });

  // An OAuth token is read out of a bearer header alone.
  it('carries it in the one header it is told to, on every route and on GraphQL', async () => {
    const sent = vi.fn((_url: string, _init: RequestInit) =>
      Promise.resolve(
        new Response(JSON.stringify({ data: {} }), { status: 200, headers: { 'content-type': 'application/json' } }),
      ),
    );
    vi.stubGlobal('fetch', sent);
    const going = AbortSignal.timeout(GitLabApiClient.REQUEST_TIMEOUT_MS);

    const bearer = httpTransport('an-oauth-token', 'https://gitlab.example.com', 'bearer');
    await bearer.gql('query Me { currentUser { id } }', {}, going);
    await bearer.rest('https://gitlab.example.com/api/v4/user', going, 'private-token');

    const eitherWay = httpTransport('glpat-notarealtoken', 'https://gitlab.example.com');
    await eitherWay.gql('query Me { currentUser { id } }', {}, going);

    expect(sent.mock.calls.map(([, init]) => new Headers(init.headers).get('authorization'))).toEqual([
      'Bearer an-oauth-token',
      'Bearer an-oauth-token',
      null,
    ]);
    expect(new Headers(sent.mock.calls[2]?.[1].headers).get('private-token')).toBe('glpat-notarealtoken');
  });

  it('hands the headers of an answer to whoever listens, on GraphQL and on REST', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(JSON.stringify({ data: {} }), {
          status: 200,
          headers: { 'content-type': 'application/json', 'ratelimit-remaining': '42' },
        }),
      ),
    );
    const heard: (string | null)[] = [];
    const listening = (headers: Headers) => heard.push(headers.get('ratelimit-remaining'));
    const transport = httpTransport('glpat-notarealtoken', 'https://gitlab.example.com');
    const going = AbortSignal.timeout(GitLabApiClient.REQUEST_TIMEOUT_MS);

    await transport.gql('query Me { currentUser { id } }', {}, going, listening);
    await transport.rest('https://gitlab.example.com/api/v4/user', going, 'private-token', listening);

    expect(heard).toEqual(['42', '42']);
  });

  describe('an envelope', () => {
    const SOME = { query: 'query A { currentUser { username } }', variables: {} };
    const OTHER = { query: 'query B { currentUser { nonsenseField } }', variables: {} };
    const posted = (status: number, body: unknown) => {
      const sent = vi.fn((_url: string, _init: RequestInit) =>
        Promise.resolve(
          new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
        ),
      );
      vi.stubGlobal('fetch', sent);
      return sent;
    };

    // Answers captured from gitlab.com on 2026-10-20.
    const REJECTED_FIELD = {
      message: "Field 'nonsenseField' doesn't exist on type 'CurrentUser'",
      extensions: { code: 'undefinedField', typeName: 'CurrentUser', fieldName: 'nonsenseField' },
    };
    const TOO_COMPLEX = { errors: [{ message: 'Query has complexity of 320, which exceeds max complexity of 250' }] };

    it('sends its operations in one POST, and answers each with its data or its own error', async () => {
      const sent = posted(200, [{ data: { currentUser: { username: 'someone' } } }, { errors: [REJECTED_FIELD] }]);

      const answers = await overHttp().fetchEnvelope([SOME, OTHER]);

      expect(sent).toHaveBeenCalledOnce();
      expect(JSON.parse(String(sent.mock.calls[0]?.[1].body))).toEqual([SOME, OTHER]);
      expect(answers).toEqual([
        { data: { currentUser: { username: 'someone' } } },
        { error: expect.objectContaining({ graphQLErrors: [REJECTED_FIELD] }) },
      ]);
    });

    it.each([
      ['its summed complexity', 200, [TOO_COMPLEX, TOO_COMPLEX], TOO_COMPLEX.errors[0]?.message],
      ['its summed length', 422, { errors: [{ message: 'Query too large' }] }, '422'],
    ])('fails whole, asked once, where GitLab refuses %s', async (_case, status, body, cause) => {
      posted(status, body);

      const error = await overHttp()
        .fetchEnvelope([SOME, OTHER])
        .catch((caught: unknown) => caught);

      expect(errorChain(error)).toEqual([
        'Failed to fetch GQL (A + B) after 1 attempts',
        expect.stringContaining(`caused by: ${cause}`),
      ]);
    });

    it(`refuses one over ${GitLabApiClient.ENVELOPE_CHARACTERS} characters of query text without sending it`, async () => {
      const sent = posted(200, []);
      const half = { query: SOME.query.padEnd(GitLabApiClient.ENVELOPE_CHARACTERS / 2), variables: {} };

      await expect(overHttp().fetchEnvelope([half, { ...half, query: `${half.query} ` }])).rejects.toThrow(
        `over the ${GitLabApiClient.ENVELOPE_CHARACTERS}`,
      );
      expect(sent).not.toHaveBeenCalled();
    });
  });

  // Nothing listens on port 1, so this failure comes from undici itself.
  it('retries a connection it could not make, which undici reports with no status at all', async () => {
    const client = overHttp();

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
    const client = overHttp();
    return errorChain(await client.fetchRest(url).catch((caught: unknown) => caught));
  };

  // A real granular refusal, re-pointed at a route the CLI still builds.
  const GRANULAR_REFUSAL = JSON.stringify({
    error: 'insufficient_granular_scope',
    error_description:
      'Access denied: This operation requires a fine-grained personal access token with the following project permissions: [Merge request: Read].',
  });

  it('names the route and what the server said, without naming the project', async () => {
    const chain = await restChain(
      'https://gitlab.example.com/api/v4/projects/closed-group%2Fclosed-project',
      restResponds(403, GRANULAR_REFUSAL, {
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(GRANULAR_REFUSAL)),
      }),
    );

    expect(chain).toEqual([
      'Failed to fetch REST /projects/:project after 1 attempts',
      '  caused by: 403 Forbidden — Access denied: This operation requires a fine-grained personal access token with the following project permissions: [Merge request: Read]. [insufficient_granular_scope]',
    ]);

    for (const line of chain) {
      expect(line).not.toContain('closed-group');
      expect(line).not.toContain('closed-project');
    }
  });
});
