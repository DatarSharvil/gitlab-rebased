import { GraphQLClient } from 'graphql-request';
import { z } from 'zod';
import type { Logger } from './run/logger';
import { ApiRequestError, LimitTooLong, requestFailure, requestLabel } from './run/request_failure';
import { TruncationTally, truncationsIn } from './run/truncation';
import { UnreachableTally, unreachableStatus } from './unreachable';

/** A batch of ids longer than a page comes back a page short, so whatever sizes a batch reads this too. */
export const CONNECTION_PAGE = 100;

export const PAGE_AFTER_A_TIMEOUT = CONNECTION_PAGE / 2;

export const wholeConnection = <TNode>(nodes: TNode[]): Connection<TNode> => ({
  nodes,
  pageInfo: { hasNextPage: false, endCursor: null },
});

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

const noEndInSight = (): Error =>
  new Error(
    `Connection walk exceeded ${GitLabApiClient.MAX_PAGES} pages without the server reporting hasNextPage: false`,
  );

const vanished = (page: number): Error =>
  new Error(`The connection vanished on page ${page}, after page ${page - 1} reported hasNextPage: true`);

const cannotAdvance = (page: number): Error =>
  new Error(`The connection reported hasNextPage on page ${page} with no endCursor, so the walk cannot advance`);

const pageInfoOf = <TNode>(connection: Connection<TNode>): Connection<TNode>['pageInfo'] => {
  const shape = connectionShape.safeParse(connection);
  if (!shape.success) {
    throw new Error(`The connection is not walkable: it must have nodes and pageInfo { hasNextPage, endCursor }`, {
      cause: shape.error,
    });
  }
  return shape.data.pageInfo;
};

/** Which header carries the token: GitLab's own API reads either, Doorkeeper reads a bearer one alone. */
export type TokenAuth = 'private-token' | 'bearer';

export interface GitLabTransport {
  gql<T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T>;
  rest<T>(url: string, signal: AbortSignal, auth: TokenAuth): Promise<T>;
}

export const responseStatus = (error: unknown): number | undefined => {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof ApiRequestError ? cause.status : undefined;
};

/** The range, not a list: one statement timeout arrives as `503` or `500`. `501` is permanent, RFC 9110 §15.6.2. */
const statusIsRetryable = (status: number): boolean => status === 429 || (status >= 500 && status !== 501);

// graphql-ruby's `Schema::Timeout`, which GitLab answers inside a `200` where a query asks for too much at once.
const TIMEOUT = /^Timeout on /;

const ranOutOfTime = (error: unknown): boolean =>
  error instanceof ApiRequestError &&
  error.graphQLErrors.length > 0 &&
  error.graphQLErrors.every(({ message }) => TIMEOUT.test(message));

export class TimedOut extends Error {
  override readonly name = 'TimedOut';
}

export const timedOut = (error: unknown): boolean => error instanceof TimedOut;

export const isRetryable = (error: unknown): boolean =>
  !(error instanceof LimitTooLong) &&
  // RFC 9110 §9.2.2 permits repeating a request that got no response, whatever its method.
  (!(error instanceof ApiRequestError) || error.status === undefined || statusIsRetryable(error.status));

const tokenHeader = (token: string, auth: TokenAuth): Record<string, string> =>
  auth === 'bearer' ? { Authorization: `Bearer ${token}` } : { 'PRIVATE-TOKEN': token };

export const httpTransport = (token: string, instanceUrl: string, sentAs?: TokenAuth): GitLabTransport => {
  const carrying = (asked: TokenAuth): Record<string, string> => tokenHeader(token, sentAs ?? asked);
  const gqlClient = new GraphQLClient(`${instanceUrl}/api/graphql`, {
    headers: carrying('private-token'),
  });

  return {
    async gql<T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> {
      try {
        return await gqlClient.request<T>({ document: query, variables, signal });
      } catch (error) {
        throw await requestFailure({ gql: error });
      }
    },

    async rest<T>(url: string, signal: AbortSignal, auth: TokenAuth): Promise<T> {
      const response = await fetch(url, {
        headers: carrying(auth),
        signal,
      });

      if (!response.ok) {
        throw await requestFailure({ rest: response });
      }

      return response.json() as Promise<T>;
    },
  };
};

export interface Occupancy {
  readonly mean: number;
  readonly elapsedMs: number;
}

class Semaphore {
  #held = 0;
  readonly #waiting: (() => void)[] = [];
  readonly #limit: number;

  #openedAt: number | undefined;
  #changedAt = 0;
  #slotMs = 0;

  constructor(limit: number) {
    this.#limit = limit;
  }

  #occupy(change: number): void {
    const now = performance.now();
    this.#slotMs += this.#held * (now - this.#changedAt);
    this.#openedAt ??= now;
    this.#changedAt = now;
    this.#held += change;
  }

  get occupancy(): Occupancy {
    const elapsedMs = this.#openedAt === undefined ? 0 : this.#changedAt - this.#openedAt;

    return { mean: elapsedMs > 0 ? this.#slotMs / elapsedMs : 0, elapsedMs };
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.#held < this.#limit) {
      this.#occupy(1);
    } else {
      await new Promise<void>((resolve) => this.#waiting.push(resolve));
    }

    try {
      return await task();
    } finally {
      const next = this.#waiting.shift();
      if (next) {
        next();
      } else {
        this.#occupy(-1);
      }
    }
  }
}

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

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
  static readonly MAX_RETRY_AFTER_MS = 60_000;
  static readonly MAX_PAGES = 1000;

  constructor(token: string, instanceUrl: string, logger: Logger, transport?: GitLabTransport) {
    this.#logger = logger;
    this.#transport = transport ?? httpTransport(token, instanceUrl);
    this.#semaphore = new Semaphore(GitLabApiClient.CONCURRENCY);
  }

  async fetchGql<T>(graphqlQuery: string, variables: Record<string, unknown>): Promise<T> {
    const answer = await this.#fetch(requestLabel({ gql: graphqlQuery }), (signal) =>
      this.#transport.gql<T>(graphqlQuery, variables, signal),
    );

    for (const field of truncationsIn(answer)) {
      this.truncated.record(field);
    }

    return answer;
  }

  fetchRest<T>(url: string, auth: TokenAuth = 'private-token'): Promise<T> {
    return this.#fetch(requestLabel({ rest: url }), (signal) => this.#transport.rest<T>(url, signal, auth));
  }

  readonly unreachable = new UnreachableTally();

  readonly truncated = new TruncationTally();

  get occupancy(): Occupancy {
    return this.#semaphore.occupancy;
  }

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

  async askInHalves<TRecord, TAnswer>(
    batch: readonly TRecord[],
    ask: (part: readonly TRecord[]) => Promise<TAnswer>,
    whenOneTimesOut?: (record: TRecord) => Promise<TAnswer>,
  ): Promise<TAnswer[]> {
    try {
      return [await ask(batch)];
    } catch (error) {
      const [record] = batch;
      if (!timedOut(error) || record === undefined) {
        throw error;
      }

      if (batch.length > 1) {
        const middle = Math.ceil(batch.length / 2);
        this.#logger.warning(`${errorMessage(error)} for ${batch.length} records; asking for ${middle} at a time`);
        const halves = await Promise.all([
          this.askInHalves(batch.slice(0, middle), ask, whenOneTimesOut),
          this.askInHalves(batch.slice(middle), ask, whenOneTimesOut),
        ]);
        return halves.flat();
      }

      if (whenOneTimesOut === undefined) {
        throw error;
      }
      this.#logger.warning(`${errorMessage(error)} for one record; paging what it holds`);
      return [await whenOneTimesOut(record)];
    }
  }

  walkConnection<TResponse, TNode>(
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
    pageSize?: number,
  ): AsyncGenerator<TNode> {
    return this.#walk(null, graphqlQuery, variables, selectConnection, pageSize);
  }

  async #pageAt<TResponse>(
    graphqlQuery: string,
    variables: Record<string, unknown>,
    pageSize: number | undefined,
  ): Promise<{ response: TResponse; pageSize: number | undefined }> {
    for (let size = pageSize; ; size = size === undefined ? size : Math.floor(size / 2)) {
      try {
        const asked = size === undefined ? variables : { ...variables, first: size };
        return { response: await this.fetchGql<TResponse>(graphqlQuery, asked), pageSize: size };
      } catch (error) {
        if (size === undefined || size <= 1 || !timedOut(error)) {
          throw error;
        }
        this.#logger.warning(`${errorMessage(error)} at a page of ${size}; asking for ${Math.floor(size / 2)}`);
      }
    }
  }

  async *#walk<TResponse, TNode>(
    from: string | null,
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
    pageSize?: number,
  ): AsyncGenerator<TNode> {
    let cursor: string | null = from;
    let size = pageSize;
    const firstPage = from === null ? 1 : 2;

    for (let page = firstPage; ; page++) {
      if (page - firstPage >= GitLabApiClient.MAX_PAGES) {
        throw noEndInSight();
      }

      const answered = await this.#pageAt<TResponse>(graphqlQuery, { ...variables, after: cursor }, size);
      size = answered.pageSize;
      const connection = selectConnection(answered.response);
      if (!connection) {
        if (page > 1) {
          throw vanished(page);
        }
        return;
      }

      const { hasNextPage, endCursor } = pageInfoOf(connection);

      yield* connection.nodes;

      if (!hasNextPage) {
        return;
      }
      if (endCursor === null) {
        throw cannotAdvance(page);
      }
      cursor = endCursor;
    }
  }

  async drainConnection<TResponse, TNode>(
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
    pageSize?: number,
  ): Promise<TNode[]> {
    const nodes: TNode[] = [];
    const walk = this.walkConnection<TResponse, TNode>(graphqlQuery, variables, selectConnection, pageSize);
    for await (const node of walk) {
      nodes.push(node);
    }
    return nodes;
  }

  async completeConnection<TResponse, TNode>(
    first: Connection<TNode>,
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
    pageSize?: number,
  ): Promise<TNode[]> {
    const { hasNextPage, endCursor } = pageInfoOf(first);
    if (!hasNextPage) {
      return first.nodes;
    }
    if (endCursor === null) {
      throw cannotAdvance(1);
    }

    const nodes = [...first.nodes];
    const walk = this.#walk<TResponse, TNode>(endCursor, graphqlQuery, variables, selectConnection, pageSize);
    for await (const node of walk) {
      nodes.push(node);
    }
    return nodes;
  }

  async #fetch<T>(label: string, request: (signal: AbortSignal) => Promise<T>): Promise<T> {
    let attempts = 0;
    let lastError: unknown;

    while (attempts < GitLabApiClient.MAX_ATTEMPTS) {
      try {
        return await this.#semaphore.run(() => request(AbortSignal.timeout(GitLabApiClient.REQUEST_TIMEOUT_MS)));
      } catch (error) {
        // Asked again as it was, GitLab times out again: only asking for less is answered.
        if (ranOutOfTime(error)) {
          throw new TimedOut(`GitLab timed out answering ${label}`, { cause: error });
        }

        attempts++;
        lastError = error;

        this.#logger.error(
          `Failed to fetch ${label} (attempt ${attempts}/${GitLabApiClient.MAX_ATTEMPTS}): ${errorMessage(error)}`,
        );

        if (attempts >= GitLabApiClient.MAX_ATTEMPTS) {
          break;
        }

        if (!isRetryable(error)) {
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

  #retryDelay(error: unknown, attempt: number): number {
    if (error instanceof ApiRequestError && error.retryAfterMs !== undefined) {
      return Math.min(error.retryAfterMs, GitLabApiClient.MAX_RETRY_AFTER_MS);
    }

    const baseDelay =
      error instanceof ApiRequestError && error.status === 429
        ? GitLabApiClient.BASE_DELAY_MS * 5
        : GitLabApiClient.BASE_DELAY_MS;
    const exponentialDelay = Math.min(baseDelay * 2 ** attempt, GitLabApiClient.MAX_DELAY_MS);

    return exponentialDelay + Math.random() * 1000;
  }
}
