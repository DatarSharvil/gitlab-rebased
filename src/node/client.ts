import { analyzeDocument, ClientError, GraphQLClient } from 'graphql-request';
import { z } from 'zod';
import type { Logger } from './logger';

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

// An allowlist, not a serialisation: `extensions` is a free-form map the server fills.
const extensionSummary = (extensions: Record<string, unknown>): string => {
  const text = (key: string): string => {
    const value = extensions[key];
    return typeof value === 'string' ? value : '';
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
    : errors.map((error) => `${error.message}${extensionSummary(error.extensions)}`).join('; ');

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
        throw new ApiRequestError(`Failed to fetch REST API: ${response.status} ${response.statusText}`, {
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
// dump used to supply incidentally.
const gqlLabel = (graphqlQuery: string): string => {
  const { operationName } = analyzeDocument(graphqlQuery);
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

  static readonly RETRYABLE_STATUSES = [429, 502, 503, 504];
  static readonly RETRYABLE_MESSAGES = ['timeout', 'connection', 'network', 'terminated', 'abort', '502', '503', '504'];

  constructor(token: string, instanceUrl: string, logger: Logger, transport?: GitLabTransport) {
    this.#logger = logger;
    this.#transport = transport ?? httpTransport(token, instanceUrl);
    this.#semaphore = new Semaphore(GitLabApiClient.CONCURRENCY);
  }

  fetchGql<T>(graphqlQuery: string, variables: Record<string, unknown>): Promise<T> {
    return this.#fetch(gqlLabel(graphqlQuery), (signal) => this.#transport.gql<T>(graphqlQuery, variables, signal));
  }

  fetchRest<T>(url: string): Promise<T> {
    return this.#fetch('REST API', (signal) => this.#transport.rest<T>(url, signal));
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
    if (error instanceof ApiRequestError && error.status === 429) {
      return true;
    }
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      return (
        message.includes('too many requests') ||
        message.includes('rate limit') ||
        message.includes('429') ||
        message.includes('quota exceeded')
      );
    }
    return false;
  }

  #isRetryable(error: unknown): boolean {
    const status = error instanceof ApiRequestError ? error.status : undefined;
    if (status !== undefined && GitLabApiClient.RETRYABLE_STATUSES.includes(status)) {
      return true;
    }
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      const messageMatch = GitLabApiClient.RETRYABLE_MESSAGES.some((term) => message.includes(term));
      return messageMatch || this.#isRateLimitError(error);
    }
    return false;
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
