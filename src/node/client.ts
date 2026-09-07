import { analyzeDocument, ClientError, GraphQLClient } from 'graphql-request';
import { z } from 'zod';
import type { Logger } from './logger';
import { UnreachableTally, unreachableStatus } from './unreachable';

export interface Connection<TNode> {
  nodes: TNode[];
  pageInfo: {
    hasNextPage: boolean;
    endCursor: string | null;
  };
}

const connectionShape = z.object({
  nodes: z.array(z.unknown()),
  pageInfo: z.object({
    hasNextPage: z.boolean(),
    endCursor: z.string().nullable(),
  }),
});

export interface GitLabTransport {
  gql<T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T>;
  rest<T>(url: string, signal: AbortSignal): Promise<T>;
}

export interface GraphQLErrorDetail {
  message: string;
  extensions: Record<string, unknown>;
}

export class ApiRequestError extends Error {
  readonly status: number | undefined;
  readonly retryAfterMs: number | undefined;
  readonly graphQLErrors: GraphQLErrorDetail[];

  constructor(
    message: string,
    options: { status?: number; retryAfterMs?: number; graphQLErrors?: GraphQLErrorDetail[] } = {},
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = options.status;
    this.retryAfterMs = options.retryAfterMs;
    this.graphQLErrors = options.graphQLErrors ?? [];
  }
}

// GitLab.com's rate-limit window is 60 seconds, so a longer Retry-After is not the server asking.
const RETRY_AFTER_CAP_MS = 60_000;

const retryAfterMs = (headers: Headers): number | undefined => {
  const seconds = Number(headers.get('retry-after'));
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return undefined;
  }
  return Math.min(seconds * 1000, RETRY_AFTER_CAP_MS);
};

/**
 * Every string below is the server's, and it is printed to a terminal and to a job log a public
 * fork publishes. A newline forges a `caused by:` line in `errorChain`'s output and an escape
 * sequence is executed by whatever renders it, so control codes are replaced rather than trusted.
 * `\p{Cc}` is exactly C0, DEL and C1 — the last of which carries `\u009b`, a single character that
 * opens an escape sequence without needing an `ESC` before it.
 */
const printable = (value: string): string => value.replace(/\p{Cc}/gu, ' ');

// An allowlist, not a serialisation: `extensions` is a free-form map the server fills.
const extensionSummary = (extensions: Record<string, unknown>): string => {
  const text = (key: string): string => {
    const value = extensions[key];
    return typeof value === 'string' ? printable(value) : '';
  };

  const field = [text('typeName'), text('fieldName')].filter((part) => part !== '').join('.');
  const summary = [text('code'), field].filter((part) => part !== '').join(' ');

  return summary === '' ? '' : ` [${summary}]`;
};

// Uncapped, so the length depends on our own query's field count and never on the data, and an
// instance missing three fields names all three at once instead of one per run.
const graphQLErrorMessage = (errors: GraphQLErrorDetail[], status: number): string =>
  errors.length === 0
    ? `GraphQL Error (Code: ${status})`
    : errors.map((error) => `${printable(error.message)}${extensionSummary(error.extensions)}`).join('; ');

/**
 * `ClientError.message` is the whole GraphQL response serialised — `data` and `body` beside
 * `errors` — and every consumer of a failed request prints it. So the message is rebuilt from
 * `errors[]` alone and the `ClientError` is not kept as `cause`, which would print it anyway.
 */
export const withResponseStatus = (error: unknown): unknown => {
  if (!(error instanceof ClientError)) {
    return error;
  }

  const graphQLErrors = (error.response.errors ?? []).map((graphQLError) => ({
    message: String(graphQLError.message),
    extensions: { ...graphQLError.extensions },
  }));

  return new ApiRequestError(graphQLErrorMessage(graphQLErrors, error.response.status), {
    status: error.response.status,
    retryAfterMs: retryAfterMs(error.response.headers),
    graphQLErrors,
  });
};

/**
 * `#fetch` wraps whatever it gave up on, so a caller reading a status looks exactly one cause
 * down — the same place `fieldIsAbsent` reads its `extensions` from.
 */
export const responseStatus = (error: unknown): number | undefined => {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof ApiRequestError ? cause.status : undefined;
};

/**
 * The whole 5xx range, because GitLab reports one condition under two codes: a statement timeout
 * is `503` from `graphql_controller.rb` and a bare `500` from Grape's catch-all, so a list holding
 * `502`/`503`/`504` and not `500` retried half of it. The range also covers whatever a proxy in
 * front of a self-managed instance emits, which no list can enumerate. `501` is the exception —
 * RFC 9110 §15.6.2 makes it the one 5xx a server states is permanent.
 */
const statusIsRetryable = (status: number): boolean => status === 429 || (status >= 500 && status !== 501);

/**
 * Route templates, matched whole. Every REST URL this client builds embeds a project or group
 * path, and `loggableRef` withholds one under CI, where the job log is not the developer's own —
 * so the label names the route and the ids stay out. Same line the GraphQL half draws: `gqlLabel`
 * names the operation and the variables are dropped.
 */
const REST_ROUTES = [
  '/user',
  '/personal_access_tokens/self',
  '/groups/:group',
  '/projects/:project',
  '/projects/:project/pipelines/:pipeline/jobs',
  '/projects/:project/issues/:issue/links',
  '/projects/:project/merge_requests/:mergeRequest/related_issues',
];

const segmentsOf = (path: string): string[] => path.split('/').filter((segment) => segment !== '');

// Matching a whole template rather than filtering segments is what makes this fail closed: a
// segment is printed only where the template that matched declares a literal, so a group named
// `self` cannot reach the log by resembling a route word.
export const restRoute = (url: string): string => {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return 'REST';
  }

  // Self-managed instances live under a subpath, so the version prefix is found rather than assumed.
  const api = pathname.indexOf('/api/v4/');
  if (api === -1) {
    return 'REST';
  }
  const requested = segmentsOf(pathname.slice(api + '/api/v4'.length));

  const matched = REST_ROUTES.find((route) => {
    const template = segmentsOf(route);
    return (
      template.length === requested.length &&
      template.every((segment, index) => segment.startsWith(':') || segment === requested[index])
    );
  });

  return matched === undefined ? 'REST' : `REST ${matched}`;
};

/**
 * A GraphQL error body is dropped because `data` rides beside `errors` and carries the records. A
 * REST GET error body has no `data`: it is a small diagnostic naming the parameter or the
 * permission, and it does not echo the value — measured on 401/403/404, and on a 400 handed
 * `<script>alert(1)</script>`, which answered `updated_after is invalid`. Kept, and still an
 * allowlist rather than a serialisation, on the same grounds as `extensionSummary`.
 */
const MAX_ERROR_BODY_BYTES = 4096;
const MAX_LINE_CHARS = 500;

const restErrorSummary = (body: unknown): string => {
  const text = (key: string): string => {
    const value = (body as Record<string, unknown> | null)?.[key];
    return typeof value === 'string' ? printable(value) : '';
  };

  // `error` is a code beside `error_description` on a granular refusal and the whole sentence on a
  // bad parameter, so it is both the last resort for the detail and the code — never twice.
  const detail = text('error_description') || text('message') || text('error');
  const code = text('error');
  const line = `${detail}${code !== '' && code !== detail ? ` [${code}]` : ''}`;

  // Capped once, assembled, and by code point rather than by UTF-16 unit. `MAX_ERROR_BODY_BYTES`
  // bounds the read and this bounds the line; capping the parts one at a time bounds it at a number
  // that is none of them, and cutting a surrogate pair in half leaves a lone surrogate, which is
  // ill-formed and reaches the log as a replacement character.
  return detail === '' ? '' : [...line].slice(0, MAX_LINE_CHARS).join('');
};

const errorDetail = async (response: Response): Promise<string> => {
  if (!(response.headers.get('content-type') ?? '').includes('application/json')) {
    return '';
  }

  // Required, not merely honoured: absent, there is no bound to read before buffering, and a
  // chunked error page from a proxy in front of a self-managed instance is exactly that case.
  const declared = response.headers.get('content-length');
  if (declared === null || !(Number(declared) <= MAX_ERROR_BODY_BYTES)) {
    return '';
  }

  const body: unknown = await response.json().catch(() => undefined);
  return restErrorSummary(body);
};

const httpTransport = (token: string, instanceUrl: string): GitLabTransport => {
  const gqlClient = new GraphQLClient(`${instanceUrl}/api/graphql`, {
    headers: {
      'PRIVATE-TOKEN': token,
    },
  });

  return {
    async gql<T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> {
      try {
        return await gqlClient.request<T>({ document: query, variables, signal });
      } catch (error) {
        throw withResponseStatus(error);
      }
    },

    async rest<T>(url: string, signal: AbortSignal): Promise<T> {
      const response = await fetch(url, {
        headers: {
          'PRIVATE-TOKEN': token,
        },
        signal,
      });

      if (!response.ok) {
        const detail = await errorDetail(response);
        const status = [String(response.status), response.statusText].filter((part) => part !== '').join(' ');

        throw new ApiRequestError(`${status}${detail === '' ? '' : ` — ${detail}`}`, {
          status: response.status,
          retryAfterMs: retryAfterMs(response.headers),
        });
      }

      return response.json() as Promise<T>;
    },
  };
};

class Semaphore {
  #held = 0;
  readonly #waiting: (() => void)[] = [];
  readonly #limit: number;

  constructor(limit: number) {
    this.#limit = limit;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.#held < this.#limit) {
      this.#held++;
    } else {
      await new Promise<void>((resolve) => this.#waiting.push(resolve));
    }

    try {
      return await task();
    } finally {
      // Hand the slot straight to the next waiter. Decrementing instead lets a caller
      // arriving before that waiter resumes take the same slot.
      const next = this.#waiting.shift();
      if (next) {
        next();
      } else {
        this.#held--;
      }
    }
  }
}

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

// Names the failing request out of our own query text, which is the diagnostic the response
// dump used to supply incidentally. It refuses a mutation on the way past, because `#fetch`
// replays a request that never got a response and only a read is safe to replay twice.
const gqlLabel = (graphqlQuery: string): string => {
  const { operationName, isMutation } = analyzeDocument(graphqlQuery);
  if (isMutation) {
    throw new Error(
      `${operationName ?? 'This document'} is a mutation, and every request this client sends is retried`,
    );
  }
  return operationName === undefined ? 'GQL' : `GQL (${operationName})`;
};

export class GitLabApiClient {
  readonly #logger: Logger;
  readonly #transport: GitLabTransport;
  readonly #semaphore: Semaphore;

  static readonly CONCURRENCY = 10;

  // Twelve times the slowest real success measured, so this only ever catches a hang.
  static readonly REQUEST_TIMEOUT_MS = 60_000;

  static readonly MAX_ATTEMPTS = 5;
  static readonly BASE_DELAY_MS = 1000;
  static readonly MAX_DELAY_MS = 30000;
  static readonly MAX_PAGES = 1000;

  constructor(token: string, instanceUrl: string, logger: Logger, transport?: GitLabTransport) {
    this.#logger = logger;
    this.#transport = transport ?? httpTransport(token, instanceUrl);
    this.#semaphore = new Semaphore(GitLabApiClient.CONCURRENCY);
  }

  // `async` so that the refusal in `gqlLabel` rejects rather than throwing past the return type,
  // which is the one place this method could raise before a promise existed.
  async fetchGql<T>(graphqlQuery: string, variables: Record<string, unknown>): Promise<T> {
    return this.#fetch(gqlLabel(graphqlQuery), (signal) => this.#transport.gql<T>(graphqlQuery, variables, signal));
  }

  fetchRest<T>(url: string): Promise<T> {
    return this.#fetch(restRoute(url), (signal) => this.#transport.rest<T>(url, signal));
  }

  /** What the run asked for and could not have. Reported once per processor, then reset. */
  readonly unreachable = new UnreachableTally();

  /**
   * `undefined` where GitLab's answer is that it has no answer for this token, and a throw for
   * everything else — so a `500` is never read as an empty project. Returning the possibility
   * rather than throwing it is what makes each caller state its own fallback, because the type
   * gives it nothing else to do.
   */
  async fetchRestIfReachable<T>(url: string): Promise<T | undefined> {
    try {
      return await this.fetchRest<T>(url);
    } catch (error) {
      const kind = unreachableStatus(responseStatus(error));
      if (kind === undefined) {
        throw error;
      }
      this.unreachable.record(kind);
      return undefined;
    }
  }

  /**
   * Yields every node of a paginated connection, terminating on `hasNextPage === false` and on
   * nothing else. Everything that would end a walk early instead throws, because a short answer
   * is indistinguishable from a complete one: a connection with no `pageInfo`, a connection that
   * vanishes after a page promised more, and `hasNextPage: true` with no cursor to follow.
   */
  async *walkConnection<TResponse, TNode>(
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
  ): AsyncGenerator<TNode> {
    let cursor: string | null = null;

    for (let page = 1; ; page++) {
      if (page > GitLabApiClient.MAX_PAGES) {
        throw new Error(
          `Connection walk exceeded ${GitLabApiClient.MAX_PAGES} pages without the server reporting hasNextPage: false`,
        );
      }

      const response = await this.fetchGql<TResponse>(graphqlQuery, { ...variables, after: cursor });
      const connection = selectConnection(response);
      if (!connection) {
        // Absent on page one is a nullable field with no data. Absent later contradicts the
        // hasNextPage that got us here.
        if (page > 1) {
          throw new Error(`Connection vanished on page ${page}, after page ${page - 1} reported hasNextPage: true`);
        }
        return;
      }

      const shape = connectionShape.safeParse(connection);
      if (!shape.success) {
        throw new Error('Connection is not walkable: it must have nodes and pageInfo { hasNextPage, endCursor }', {
          cause: shape.error,
        });
      }

      yield* connection.nodes;

      const { hasNextPage, endCursor } = shape.data.pageInfo;
      if (!hasNextPage) {
        return;
      }
      if (endCursor === null) {
        throw new Error(
          `Connection reported hasNextPage on page ${page} with no endCursor, so the walk cannot advance`,
        );
      }
      cursor = endCursor;
    }
  }

  async #fetch<T>(label: string, request: (signal: AbortSignal) => Promise<T>): Promise<T> {
    let attempts = 0;
    let lastError: unknown;

    while (attempts < GitLabApiClient.MAX_ATTEMPTS) {
      try {
        return await this.#semaphore.run(() => request(AbortSignal.timeout(GitLabApiClient.REQUEST_TIMEOUT_MS)));
      } catch (error) {
        attempts++;
        lastError = error;

        this.#logger.error(
          `Failed to fetch ${label} (attempt ${attempts}/${GitLabApiClient.MAX_ATTEMPTS}): ${errorMessage(error)}`,
        );

        if (attempts >= GitLabApiClient.MAX_ATTEMPTS) {
          break;
        }

        if (!this.#isRetryable(error)) {
          this.#logger.error('Error is not retryable, skipping remaining attempts');
          break;
        }

        const delay = this.#retryDelay(error, attempts - 1);
        this.#logger.info(`Retrying after ${Math.round(delay)}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    throw new Error(`Failed to fetch ${label} after ${attempts} attempts`, { cause: lastError });
  }

  #isRateLimitError(error: unknown): boolean {
    return error instanceof ApiRequestError && error.status === 429;
  }

  #isRetryable(error: unknown): boolean {
    // No status means no response to read one from: a reset socket, a refused connection, a DNS
    // failure and the request timeout all land here, and undici reports the first three with the
    // bare message `fetch failed` and the reason on `cause.code`. Replaying one is safe because
    // every operation this client sends is a read, which RFC 9110 §9.2.2 permits repeating
    // regardless of method — the GraphQL half rides on POST, so the method alone would not say so.
    if (!(error instanceof ApiRequestError) || error.status === undefined) {
      return true;
    }
    return statusIsRetryable(error.status);
  }

  #retryDelay(error: unknown, attempt: number): number {
    if (error instanceof ApiRequestError && error.retryAfterMs !== undefined) {
      return error.retryAfterMs;
    }

    const baseDelay = this.#isRateLimitError(error) ? GitLabApiClient.BASE_DELAY_MS * 5 : GitLabApiClient.BASE_DELAY_MS;
    const exponentialDelay = Math.min(baseDelay * 2 ** attempt, GitLabApiClient.MAX_DELAY_MS);

    // Jitter, so concurrent retries do not re-collide.
    return exponentialDelay + Math.random() * 1000;
  }
}
