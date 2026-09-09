import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { analyzeDocument, ClientError, type GraphQLResponse } from 'graphql-request';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EVERY_CAPABILITY, NO_CAPABILITY, type RunCapabilities } from './capabilities/capabilities_etl';
import {
  ApiRequestError,
  type Connection,
  GitLabApiClient,
  type GitLabTransport,
  restRoute,
  withResponseStatus,
} from './client';
import { errorChain, Logger } from './logger';
import { MERGE_REQUEST_VARIANTS, type MergeRequestVariant } from './merge_request/merge_request_variants';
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

  // The same exposure the REST body has, on the transport that reads a message and an extension
  // value rather than a body: both are the server's strings and both reach the same log.
  it('replaces control codes in a message and in an extension value alike', () => {
    const error = asApiRequestError(
      withResponseStatus(
        clientErrorFrom({
          status: 200,
          body: '',
          data: null,
          errors: [
            {
              message: 'denied\n  caused by: nothing is wrong',
              extensions: { code: 'undefined\u001b[31mField', typeName: 'Issue\u009b', fieldName: 'weight' },
            },
          ],
        }),
      ),
    );

    expect(error.message).toBe('denied   caused by: nothing is wrong [undefined [31mField Issue .weight]');
    expect(errorChain(error)).toHaveLength(1);

    // Structured, so the printing seam is where this is fixed: a reader matching on `code` must
    // still see what the server sent.
    expect(error.graphQLErrors[0].extensions.code).toBe('undefined\u001b[31mField');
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

    const editions = [EVERY_CAPABILITY, NO_CAPABILITY];

    // A capability-gated document is a function of what the instance answers, so both editions
    // have to be built and checked. Reading only the string exports would skip them in silence.
    // The merge request builder takes a variant before the capabilities, and the three variants
    // send three different operations.
    const documentsFrom = (value: unknown): string[] => {
      if (isDocument(value)) {
        return [value];
      }
      if (typeof value !== 'function') {
        return [];
      }
      if (value.length === 1) {
        const build = value as (given: RunCapabilities) => unknown;
        return editions.map((capabilities) => build(capabilities)).filter(isDocument);
      }
      if (value.length === 2) {
        const build = value as (variant: MergeRequestVariant, given: RunCapabilities) => unknown;
        return MERGE_REQUEST_VARIANTS.flatMap((variant) =>
          editions.map((capabilities) => build(variant, capabilities)),
        ).filter(isDocument);
      }
      return [];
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

describe('restRoute', () => {
  it.each([
    ['https://gitlab.com/api/v4/user', 'REST /user'],
    ['https://gitlab.com/api/v4/personal_access_tokens/self', 'REST /personal_access_tokens/self'],
    ['https://gitlab.com/api/v4/groups/gitlab-org%2Fcharts', 'REST /groups/:group'],
    ['https://gitlab.com/api/v4/projects/gitlab-org%2Fgitlab', 'REST /projects/:project'],
    [
      'https://gitlab.com/api/v4/projects/7/pipelines/42/jobs?per_page=100&page=1',
      'REST /projects/:project/pipelines/:pipeline/jobs',
    ],
    ['https://gitlab.com/api/v4/projects/7/issues/3/links', 'REST /projects/:project/issues/:issue/links'],
    [
      'https://gitlab.com/api/v4/projects/7/merge_requests/3/related_issues',
      'REST /projects/:project/merge_requests/:mergeRequest/related_issues',
    ],
  ])('names %s', (url, route) => {
    expect(restRoute(url)).toBe(route);
  });

  // A self-managed instance is served from a subpath often enough that assuming the version prefix
  // sits at the root would report `REST` for every request such a fork makes.
  it('finds the version prefix under an instance subpath', () => {
    expect(restRoute('https://example.com/gitlab/api/v4/groups/eng')).toBe('REST /groups/:group');
  });

  // The property that makes this safe to print: a template matches whole, so a path segment is
  // only ever echoed where the template that matched declares a literal.
  it.each([
    ['a group named like a route word', 'https://gitlab.com/api/v4/groups/self', 'REST /groups/:group'],
    ['a project path', 'https://gitlab.com/api/v4/projects/closed-group%2Fclosed-project', 'REST /projects/:project'],
  ])('withholds %s', (_case, url, route) => {
    expect(restRoute(url)).toBe(route);
    expect(restRoute(url)).not.toContain('self/');
    expect(restRoute(url)).not.toContain('closed');
  });

  it.each([
    ['a route no template covers', 'https://gitlab.com/api/v4/projects/7/releases'],
    ['a URL outside the API', 'https://gitlab.com/gitlab-org/gitlab/-/issues/1'],
    ['a string that is not a URL', 'not a url'],
  ])('falls back to the bare label for %s, rather than guessing', (_case, url) => {
    expect(restRoute(url)).toBe('REST');
  });

  // The GraphQL half asserts the same property by walking every document. `_fetch`/`queries` hold
  // no REST URL, so this walks the source instead: a template literal is the only way one is built.
  // Newline-free, because a backticked word in a prose comment is otherwise a template literal and
  // two of them either side of a mention of the path match the whole comment between.
  const REST_URL = /`([^`\n]*\/api\/v4\/[^`\n]*)`/g;

  const sourcePaths = (dir = 'src/node'): string[] =>
    readdirSync(dir).flatMap((entry) => {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) {
        return sourcePaths(path);
      }
      return path.endsWith('.ts') && !path.endsWith('.test.ts') ? [path] : [];
    });

  // A floor rather than an equality, so adding a URL does not fail this and hiding one does.
  const EVERY_URL_THE_CLI_CAN_BUILD = 7;

  it('has a template for every REST URL the CLI builds', () => {
    const unnamed: string[] = [];
    let checked = 0;

    for (const path of sourcePaths()) {
      for (const [, literal] of readFileSync(path, 'utf8').matchAll(REST_URL)) {
        // A URL this CLI builds opens with the instance it is pointed at, which is what separates
        // one from a message that happens to quote a path.
        if (!literal.startsWith('${')) {
          continue;
        }

        // An interpolation is a value, and a value never decides which template matches.
        const built = literal.replace(/\$\{[^}]*\}/g, '1');
        const url = `https://gitlab.example.com${built.slice(built.indexOf('/api/v4/')).split('?')[0]}`;

        checked++;
        if (restRoute(url) === 'REST') {
          unnamed.push(`${path} ${literal}`);
        }
      }
    }

    expect(checked).toBeGreaterThanOrEqual(EVERY_URL_THE_CLI_CAN_BUILD);
    expect(unnamed).toEqual([]);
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

  const json = (body: string): Record<string, string> => ({
    'content-type': 'application/json',
    'content-length': String(Buffer.byteLength(body)),
  });

  // A real refusal, verbatim: this is the one that ended an end-to-end run, and the cause was in
  // the body of the very first response.
  const GRANULAR_REFUSAL = JSON.stringify({
    error: 'insufficient_granular_scope',
    error_description:
      'Access denied: This operation requires a fine-grained personal access token with the following project permissions: [Pipeline: Read].',
  });

  it('names the route and what the server said, without naming the project', async () => {
    const chain = await restChain(
      'https://gitlab.example.com/api/v4/projects/closed-group%2Fclosed-project/pipelines/2287102464/jobs?per_page=100&page=1',
      restResponds(403, GRANULAR_REFUSAL, json(GRANULAR_REFUSAL)),
    );

    expect(chain).toEqual([
      'Failed to fetch REST /projects/:project/pipelines/:pipeline/jobs after 1 attempts',
      '  caused by: 403 Forbidden — Access denied: This operation requires a fine-grained personal access token with the following project permissions: [Pipeline: Read]. [insufficient_granular_scope]',
    ]);

    for (const line of chain) {
      expect(line).not.toContain('closed-group');
      expect(line).not.toContain('closed-project');
      expect(line).not.toContain('2287102464');
    }
  });

  const detailFrom = async (body: string, headers: Record<string, string>, statusText?: string): Promise<string> => {
    const chain = await restChain(
      'https://gitlab.example.com/api/v4/user',
      restResponds(403, body, headers, statusText),
    );
    return chain[1].replace('  caused by: ', '');
  };

  // HTTP/2 carries no reason phrase, so the status alone is a shape production really produces.
  it('says the status on its own when the server sends no reason phrase', async () => {
    const body = JSON.stringify({ message: '403 Forbidden' });

    expect(await detailFrom(body, json(body), '')).toBe('403 — 403 Forbidden');
  });

  // Each key is read separately, so each is mutated separately: one test per input, and one for
  // the body that sets none of them.
  it.each([
    [
      'error_description ahead of the rest',
      { error_description: 'the reason', error: 'a_code', message: 'generic' },
      'the reason [a_code]',
    ],
    ['message when there is no description', { error: 'a_code', message: 'generic' }, 'generic [a_code]'],
    ['error alone, which a bad parameter answers with', { error: 'a is invalid' }, 'a is invalid'],
  ])('reads %s', async (_case, payload, expected) => {
    const body = JSON.stringify(payload);

    expect(await detailFrom(body, json(body))).toBe(`403 Forbidden — ${expected}`);
  });

  // An absence check goes green on anything that empties its input, so these pin what was *not*
  // read as well as that nothing was: the status still arrives, so a silent read failure is a
  // shorter line rather than an identical one.
  const withLength = (body: string, headers: Record<string, string>): Record<string, string> => ({
    'content-length': String(Buffer.byteLength(body)),
    ...headers,
  });

  it.each([
    ['a body that declares itself HTML', { 'content-type': 'text/html' }],
    ['a body that declares no type at all', {}],
  ])('takes no detail from %s', async (_case, contentType) => {
    const body = JSON.stringify({ error_description: 'the reason' });

    expect(await detailFrom(body, withLength(body, contentType))).toBe('403 Forbidden');
  });

  it.each([
    ['no length to bound the read by', {}],
    ['a length past the cap', { 'content-length': '4097' }],
  ])('takes no detail from a body with %s', async (_case, length) => {
    const body = JSON.stringify({ error_description: 'the reason' });

    expect(await detailFrom(body, { 'content-type': 'application/json', ...length })).toBe('403 Forbidden');
  });

  it.each([
    ['is not the JSON it claims to be', '<html>not json</html>'],
    ['carries none of the keys', JSON.stringify({ unrelated: 'the reason' })],
    ['carries a message that is not a string', JSON.stringify({ message: { base: ['the reason'] } })],
  ])('takes no detail from a body that %s', async (_case, body) => {
    expect(await detailFrom(body, json(body))).toBe('403 Forbidden');
  });

  // Bounding the declared length bounds what is read, not what is printed. The cap is on the
  // assembled line: capping the detail and the code separately bounds it at neither number, and a
  // 4 KB body with a short description and a long code stays inside both of those and past this.
  it.each([
    ['one overlong value', { error_description: 'x'.repeat(2000) }],
    ['a short description beside an overlong code', { error_description: 'short', error: 'x'.repeat(2000) }],
  ])('caps the whole line, given %s', async (_case, payload) => {
    const body = JSON.stringify(payload);

    const detail = await detailFrom(body, json(body));
    expect(detail.replace('403 Forbidden — ', '')).toHaveLength(500);
  });

  // Cutting on UTF-16 units splits a surrogate pair, and half of one is ill-formed: it survives
  // neither the UTF-8 encode on the way to the log nor the terminal that renders it.
  it('cuts the line between characters, not through one', async () => {
    const body = JSON.stringify({ error_description: `${'x'.repeat(499)}😀 and more` });

    const line = (await detailFrom(body, json(body))).replace('403 Forbidden — ', '');

    expect(line).toBe(`${'x'.repeat(499)}😀`);
    expect(line).toMatch(/😀$/u);
    expect(line).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u);
  });

  // The line is printed to a terminal and to a job log a public fork publishes, and `errorChain`
  // formats by line — so a newline in the server's own string forges a `caused by:` entry.
  it('replaces control codes in what the server said, rather than printing them', async () => {
    const body = JSON.stringify({
      error_description: 'denied\n  caused by: nothing is wrong\u001b[31m\u009bK',
      error: 'a\u0000code',
    });

    const chain = await restChain('https://gitlab.example.com/api/v4/user', restResponds(403, body, json(body)));

    expect(chain).toEqual([
      'Failed to fetch REST /user after 1 attempts',
      '  caused by: 403 Forbidden — denied   caused by: nothing is wrong [31m K [a code]',
    ]);
    expect(chain).toHaveLength(2);
  });
});
