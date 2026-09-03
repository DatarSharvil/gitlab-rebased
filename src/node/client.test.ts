import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { analyzeDocument, ClientError, type GraphQLResponse } from 'graphql-request';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EVERY_CAPABILITY, NO_CAPABILITY, type RunCapabilities } from './capabilities/capabilities_etl';
import { ApiRequestError, type Connection, GitLabApiClient, type GitLabTransport, withResponseStatus } from './client';
import { errorChain, Logger } from './logger';
import { collectStrings, withoutRetryBackoff } from './testing/etl_harness';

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

// The query modules, which hold every document the CLI sends and nothing with an import side
// effect. A fragment interpolated into a document makes the raw source unparseable, so these are
// imported rather than read as text.
const queryModulePaths = (dir = 'src/node'): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return queryModulePaths(path);
    }
    return /(_fetch|queries\/[a-z_]+)\.ts$/.test(path) ? [path] : [];
  });

// A floor rather than an equality, so adding a document does not fail this and hiding one does.
// It only does the second while it equals the count, so it comes down whenever a document goes.
const EVERY_DOCUMENT_THE_CLI_CAN_SEND = 34;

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

interface CapturedResponse {
  status: number;
  body: string;
  data?: unknown;
  errors?: { message: string; extensions?: Record<string, unknown> }[];
}

const clientErrorFrom = (response: CapturedResponse): ClientError =>
  new ClientError({ headers: new Headers(), ...response } as unknown as GraphQLResponse, {
    query: 'query IssuesAsAuthor($username: String!) { issues(authorUsername: $username) { nodes { title } } }',
    variables: { username: 'someone' },
  });

// Captured from https://salsa.debian.org and https://gitlab.gnome.org: the unmodified
// issueAuthoredQuery against a Community Edition instance, HTTP 200 with three errors and no data.
const ceValidationErrors = [
  {
    message: "Field 'weight' doesn't exist on type 'Issue'",
    locations: [{ line: 26, column: 9 }],
    path: ['query IssuesAsAuthor', 'issues', 'nodes', 'weight'],
    extensions: { code: 'undefinedField', typeName: 'Issue', fieldName: 'weight' },
  },
  {
    message: "Field 'epic' doesn't exist on type 'Issue'",
    locations: [{ line: 39, column: 9 }],
    path: ['query IssuesAsAuthor', 'issues', 'nodes', 'epic'],
    extensions: { code: 'undefinedField', typeName: 'Issue', fieldName: 'epic' },
  },
  {
    message: "Field 'blockedByIssues' doesn't exist on type 'Issue'",
    locations: [{ line: 44, column: 9 }],
    path: ['query IssuesAsAuthor', 'issues', 'nodes', 'blockedByIssues'],
    extensions: { code: 'undefinedField', typeName: 'Issue', fieldName: 'blockedByIssues' },
  },
];

const ceValidationResponse: CapturedResponse = {
  status: 200,
  errors: ceValidationErrors,
  body: JSON.stringify({ errors: ceValidationErrors }),
};

// The shape GitLab returns when one field raises and its siblings resolve: HTTP 200 carrying
// `errors` and `data` together, the error itself with no `extensions` at all. Captured against
// gitlab.com; the records are stand-ins so the assertions below have known needles.
const partialResolutionResponse = (title: string): CapturedResponse => {
  const data = {
    issues: {
      nodes: [
        {
          iid: '4181',
          title,
          description: 'Board deck attached, please do not circulate outside the working group.',
          confidential: true,
        },
      ],
    },
    runners: null,
  };
  const errors = [
    {
      message:
        "The resource that you are attempting to access does not exist or you don't have permission to perform this action",
      locations: [{ line: 13, column: 5 }],
      path: ['runners'],
    },
  ];

  return { status: 200, data, errors, body: JSON.stringify({ data, errors }) };
};

// A non-2xx whose body is not GraphQL JSON. `runRequest` then builds the ClientError from
// `{ status, headers, body }` alone, so there is no `errors` array to report from.
const proxyFailureResponse: CapturedResponse = {
  status: 502,
  body: '<!DOCTYPE html>\n<html>\n<head><title>502 Bad Gateway</title></head>\n<body>502 Bad Gateway</body>\n</html>',
};

const asApiRequestError = (error: unknown): ApiRequestError => {
  expect(error).toBeInstanceOf(ApiRequestError);
  return error as ApiRequestError;
};

describe('withResponseStatus', () => {
  it('reports every GraphQL error with its extensions, so one run names all of a schema gap', () => {
    const error = asApiRequestError(withResponseStatus(clientErrorFrom(ceValidationResponse)));

    expect(error.message).toBe(
      "Field 'weight' doesn't exist on type 'Issue' [undefinedField Issue.weight]; " +
        "Field 'epic' doesn't exist on type 'Issue' [undefinedField Issue.epic]; " +
        "Field 'blockedByIssues' doesn't exist on type 'Issue' [undefinedField Issue.blockedByIssues]",
    );
    expect(error.graphQLErrors.map((graphQLError) => graphQLError.extensions)).toEqual([
      { code: 'undefinedField', typeName: 'Issue', fieldName: 'weight' },
      { code: 'undefinedField', typeName: 'Issue', fieldName: 'epic' },
      { code: 'undefinedField', typeName: 'Issue', fieldName: 'blockedByIssues' },
    ]);
    expect(error.status).toBe(200);
  });

  it('keeps no part of the response out of errors[], including the records that did resolve', () => {
    const response = partialResolutionResponse('Investigate the acquisition timeline');
    const error = asApiRequestError(withResponseStatus(clientErrorFrom(response)));

    for (const value of collectStrings(response.data)) {
      expect(error.message).not.toContain(value);
    }
    expect(error.message).not.toContain(response.body);
    expect(error.message).not.toContain('"data"');
    expect(error.message).not.toContain('"body"');
    expect(error.message).not.toContain('$username');
    expect(error.message).toBe(
      "The resource that you are attempting to access does not exist or you don't have permission to perform this action",
    );
    expect(error.graphQLErrors).toEqual([{ message: error.message, extensions: {} }]);
  });

  it('reports the status alone when the response carries no errors to report', () => {
    const error = asApiRequestError(withResponseStatus(clientErrorFrom(proxyFailureResponse)));

    expect(error.message).toBe('GraphQL Error (Code: 502)');
    expect(error.graphQLErrors).toEqual([]);
    expect(error.status).toBe(502);
  });

  it('does not link the ClientError as a cause, which would print the response again', () => {
    const error = asApiRequestError(
      withResponseStatus(clientErrorFrom(partialResolutionResponse('Investigate the acquisition timeline'))),
    );

    expect(error.cause).toBeUndefined();
    expect(errorChain(error)).toHaveLength(1);
  });

  it('passes anything that is not a ClientError through untouched', () => {
    const error = new Error('fetch failed');

    expect(withResponseStatus(error)).toBe(error);
  });
});

describe('retry classification', () => {
  const attemptsFor = async (response: CapturedResponse): Promise<number> => {
    let attempts = 0;
    const client = clientWith(() => {
      attempts++;
      return Promise.reject(withResponseStatus(clientErrorFrom(response)));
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

describe('request labels', () => {
  const labelFrom = async (query: string): Promise<string> => {
    const client = clientWith(() => Promise.reject(new ApiRequestError('Invalid token', { status: 401 })));

    return await client
      .fetchGql(query, {})
      .then(() => '')
      .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));
  };

  it('names the operation that failed, which the query text supplies for free', async () => {
    expect(
      await labelFrom('query IssuesAsAuthor($username: String!) { issues(authorUsername: $username) { count } }'),
    ).toBe('Failed to fetch GQL (IssuesAsAuthor) after 1 attempts');
  });

  it('falls back to the bare label when a document has no name to report', async () => {
    expect(await labelFrom('{ __typename }')).toBe('Failed to fetch GQL after 1 attempts');
  });

  // The document walk below only reaches `*_fetch.ts` and `queries/`, so this is what actually
  // holds the invariant `#isRetryable` leans on: every GraphQL request passes through here.
  it('refuses to send a mutation, which it would replay on a lost response', async () => {
    const client = clientWith(<T>(): Promise<T> => Promise.resolve({} as T));

    // Rejecting rather than throwing past the `Promise<T>` return type is the point, so the call
    // is made once, on its own line: a synchronous throw fails the test here, before the await.
    const sending = client.fetchGql('mutation RotateToken($id: ID!) { rotate(id: $id) { errors } }', {});

    expect(sending).toBeInstanceOf(Promise);
    await expect(sending).rejects.toThrow(/RotateToken is a mutation/);
  });

  // The fallback above is why an anonymous document costs a diagnostic rather than breaking a run,
  // which is how four of them went unnoticed.
  it('has a name to report for every document the CLI can send, and sends no mutation', async () => {
    const anonymous: string[] = [];
    const mutations: string[] = [];
    let checked = 0;

    const isDocument = (value: unknown): value is string =>
      typeof value === 'string' && /\b(query|mutation)\s*[\w(]/.test(value);

    // A capability-gated document is a function of what the instance answers, so both editions
    // have to be built and checked. Reading only the string exports would skip them in silence.
    const documentsFrom = (value: unknown): string[] => {
      if (isDocument(value)) {
        return [value];
      }
      if (typeof value !== 'function' || value.length !== 1) {
        return [];
      }
      return [EVERY_CAPABILITY, NO_CAPABILITY]
        .map((capabilities) => (value as (given: RunCapabilities) => unknown)(capabilities))
        .filter(isDocument);
    };

    for (const path of queryModulePaths()) {
      const module: Record<string, unknown> = await import(resolve(path));
      for (const [name, value] of Object.entries(module)) {
        for (const document of documentsFrom(value)) {
          checked++;
          const { operationName, isMutation } = analyzeDocument(document);
          if (operationName === undefined) {
            anonymous.push(`${path} ${name}`);
          }
          if (isMutation) {
            mutations.push(`${path} ${name}`);
          }
        }
      }
    }

    expect(checked).toBeGreaterThanOrEqual(EVERY_DOCUMENT_THE_CLI_CAN_SEND);
    expect(anonymous).toEqual([]);
    // Retrying a lost response replays the operation, and `#isRetryable` retries anything that
    // never got one. That is safe while every operation is a read, and the transport cannot say
    // so on its own: the GraphQL half sends POST.
    expect(mutations).toEqual([]);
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
      `Failed to fetch REST API after ${GitLabApiClient.MAX_ATTEMPTS} attempts`,
      '  caused by: fetch failed',
    ]);
  });
});
