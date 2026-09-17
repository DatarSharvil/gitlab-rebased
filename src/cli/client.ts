import { GraphQLClient } from 'graphql-request';
import { z } from 'zod';
import type { Logger } from './logger';
import { ApiRequestError, requestFailure, requestLabel } from './request_failure';
import { TruncationTally, truncationsIn } from './truncation';
import { UnreachableTally, unreachableStatus } from './unreachable';

/** A batch of ids longer than a page comes back a page short, so whatever sizes a batch reads this too. */
export const CONNECTION_PAGE = 100;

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

/** Each carries the page it refused on: a refusal without one is unfindable in a job log. */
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
  // `#fetch` wraps whatever it gave up on, so a status is exactly one cause down, never deeper.
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof ApiRequestError ? cause.status : undefined;
};

/** The range, not a list: one statement timeout arrives as `503` or `500`. `501` is permanent, RFC 9110 §15.6.2. */
const statusIsRetryable = (status: number): boolean => status === 429 || (status >= 500 && status !== 501);

const tokenHeader = (token: string, auth: TokenAuth): Record<string, string> =>
  auth === 'bearer' ? { Authorization: `Bearer ${token}` } : { 'PRIVATE-TOKEN': token };

/**
 * Exported so a caller that means to wrap the real transport can name it, rather than stand in for it.
 *
 * `sentAs` overrides the route-by-route choice below. A personal access token is read out of either
 * header, so the CLI lets each route ask for the one it reads; an OAuth token is Doorkeeper's and is
 * read out of a bearer header alone, so a run holding one says so once and every request carries it
 * that way.
 */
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
  /** Requests in flight at once, averaged over `elapsedMs`. Never above `CONCURRENCY`. */
  readonly mean: number;
  /** From the first request taking a slot to the last one giving one back. */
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

  /** The only writer of `#held`, so no change to occupancy can go unweighed. */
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
      // Decrementing instead lets a caller arriving before that waiter resumes take the same slot.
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
  static readonly MAX_PAGES = 1000;

  constructor(token: string, instanceUrl: string, logger: Logger, transport?: GitLabTransport) {
    this.#logger = logger;
    this.#transport = transport ?? httpTransport(token, instanceUrl);
    this.#semaphore = new Semaphore(GitLabApiClient.CONCURRENCY);
  }

  // `async` so `requestLabel`'s mutation refusal rejects rather than throwing past the return type.
  async fetchGql<T>(graphqlQuery: string, variables: Record<string, unknown>): Promise<T> {
    const answer = await this.#fetch(requestLabel({ gql: graphqlQuery }), (signal) =>
      this.#transport.gql<T>(graphqlQuery, variables, signal),
    );

    // Here rather than at each reader: the nodes past the first page were never in the answer to miss.
    for (const field of truncationsIn(answer)) {
      this.truncated.record(field);
    }

    return answer;
  }

  fetchRest<T>(url: string, auth: TokenAuth = 'private-token'): Promise<T> {
    return this.#fetch(requestLabel({ rest: url }), (signal) => this.#transport.rest<T>(url, signal, auth));
  }

  /** Reported once per processor, then reset. */
  readonly unreachable = new UnreachableTally();

  /** Reported the same way. */
  readonly truncated = new TruncationTally();

  get occupancy(): Occupancy {
    return this.#semaphore.occupancy;
  }

  async fetchRestIfReachable<T>(url: string): Promise<T | undefined> {
    try {
      return await this.fetchRest<T>(url);
    } catch (error) {
      const kind = unreachableStatus(responseStatus(error));
      // Everything but GitLab's own "no answer for this token", so a `500` is never an empty project.
      if (kind === undefined) {
        throw error;
      }
      this.unreachable.record(kind);
      return undefined;
    }
  }

  walkConnection<TResponse, TNode>(
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
  ): AsyncGenerator<TNode> {
    return this.#walk(null, graphqlQuery, variables, selectConnection);
  }

  async *#walk<TResponse, TNode>(
    from: string | null,
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
  ): AsyncGenerator<TNode> {
    let cursor: string | null = from;
    // A continuation starts at page two: the page a refusal names is the connection's, not the request's.
    const firstPage = from === null ? 1 : 2;

    for (let page = firstPage; ; page++) {
      if (page - firstPage >= GitLabApiClient.MAX_PAGES) {
        throw noEndInSight();
      }

      const response = await this.fetchGql<TResponse>(graphqlQuery, { ...variables, after: cursor });
      const connection = selectConnection(response);
      if (!connection) {
        // Absent on page one is a nullable field with no data; absent later contradicts a `hasNextPage`.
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
  ): Promise<TNode[]> {
    const nodes: TNode[] = [];
    for await (const node of this.walkConnection<TResponse, TNode>(graphqlQuery, variables, selectConnection)) {
      nodes.push(node);
    }
    return nodes;
  }

  /** A batch's connections share one cursor variable, so only a record that overflowed its page is walked. */
  async completeConnection<TResponse, TNode>(
    first: Connection<TNode>,
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
  ): Promise<TNode[]> {
    const { hasNextPage, endCursor } = pageInfoOf(first);
    if (!hasNextPage) {
      return first.nodes;
    }
    if (endCursor === null) {
      throw cannotAdvance(1);
    }

    const nodes = [...first.nodes];
    for await (const node of this.#walk<TResponse, TNode>(endCursor, graphqlQuery, variables, selectConnection)) {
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
    // No status means no response: replaying is safe because every operation here is a read, POST
    // or not, which RFC 9110 §9.2.2 permits repeating regardless of method.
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

    return exponentialDelay + Math.random() * 1000;
  }
}
