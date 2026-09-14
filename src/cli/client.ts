import { GraphQLClient } from 'graphql-request';
import { z } from 'zod';
import type { Logger } from './logger';
import { ApiRequestError, requestFailure, requestLabel } from './request_failure';
import { TruncationTally, truncationsIn } from './truncation';
import { UnreachableTally, unreachableStatus } from './unreachable';

/**
 * The page GitLab hands a connection, which every query here also asks for by name. Here as well,
 * because one thing outside a query depends on it: a batch of ids longer than a page comes back a
 * page short, so whatever decides how long a batch is has to read the same number.
 */
export const CONNECTION_PAGE = 100;

/** A connection the run walks: the page, and where to ask for the one after it. */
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

/**
 * Every way a walk ends other than the server reporting `hasNextPage: false`, in the one vocabulary
 * both walks below use. Each carries the page it refused on, because a refusal that said only what
 * happened leaves the request it happened to unfindable in a job log.
 */
const noEndInSight = (): Error =>
  new Error(
    `Connection walk exceeded ${GitLabApiClient.MAX_PAGES} pages without the server reporting hasNextPage: false`,
  );

const vanished = (page: number): Error =>
  new Error(`The connection vanished on page ${page}, after page ${page - 1} reported hasNextPage: true`);

const cannotAdvance = (page: number): Error =>
  new Error(`The connection reported hasNextPage on page ${page} with no endCursor, so the walk cannot advance`);

/** Where a page says the next one is, refusing a page that cannot say. */
const pageInfoOf = <TNode>(connection: Connection<TNode>): Connection<TNode>['pageInfo'] => {
  const shape = connectionShape.safeParse(connection);
  if (!shape.success) {
    throw new Error(`The connection is not walkable: it must have nodes and pageInfo { hasNextPage, endCursor }`, {
      cause: shape.error,
    });
  }
  return shape.data.pageInfo;
};

export interface GitLabTransport {
  gql<T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T>;
  rest<T>(url: string, signal: AbortSignal): Promise<T>;
}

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
 * The transport the client builds for itself when it is given none: the instance, over the network,
 * with the token on every request. Exported so a caller that means to wrap it can name the thing it
 * is wrapping, which is the only way to stand in front of the real one rather than instead of it.
 */
export const httpTransport = (token: string, instanceUrl: string): GitLabTransport => {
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
        throw await requestFailure({ gql: error });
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
        throw await requestFailure({ rest: response });
      }

      return response.json() as Promise<T>;
    },
  };
};

/**
 * How busy the limiter was over the span it was busy for. The mean is weighted by how long each
 * level of occupancy was held, so a run that touched the ceiling once is told from one that lived
 * there — which is the difference between a run held up by the number of requests it makes and one
 * held up by work it did a step at a time.
 */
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

  /** When the first slot was taken, and when occupancy last changed: the ends of the span. */
  #openedAt: number | undefined;
  #changedAt = 0;
  /** The integral of occupancy over that span, in slot-milliseconds. */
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
      // Hand the slot straight to the next waiter, which leaves occupancy where it is.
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

  // `async` so that the mutation refusal in `requestLabel` rejects rather than throwing past the
  // return type, which is the one place this method could raise before a promise existed.
  async fetchGql<T>(graphqlQuery: string, variables: Record<string, unknown>): Promise<T> {
    const answer = await this.#fetch(requestLabel({ gql: graphqlQuery }), (signal) =>
      this.#transport.gql<T>(graphqlQuery, variables, signal),
    );

    // Here rather than at each reader, because a reader is exactly what an overflowed bound has
    // none of: the nodes past the first page were never in the answer for anyone to miss.
    for (const field of truncationsIn(answer)) {
      this.truncated.record(field);
    }

    return answer;
  }

  fetchRest<T>(url: string): Promise<T> {
    return this.#fetch(requestLabel({ rest: url }), (signal) => this.#transport.rest<T>(url, signal));
  }

  /** What the run asked for and could not have. Reported once per processor, then reset. */
  readonly unreachable = new UnreachableTally();

  /** And what it asked for, was given a page of, and could not ask the rest of. Reported the same way. */
  readonly truncated = new TruncationTally();

  /** How busy the limiter has been. Read-only: a census reports this, and nothing steers by it. */
  get occupancy(): Occupancy {
    return this.#semaphore.occupancy;
  }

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
  walkConnection<TResponse, TNode>(
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
  ): AsyncGenerator<TNode> {
    return this.#walk(null, graphqlQuery, variables, selectConnection);
  }

  /**
   * The walk itself, from the beginning or from a cursor a page the caller already holds ended at.
   * A continuation starts at page two, because it does: the page numbers a refusal reports are the
   * connection's, and a message naming the request rather than the page sends somebody to the
   * wrong one. It is also what makes the absent-connection rule right for both — absent on page one
   * is a nullable field with no data, and absent anywhere later contradicts a `hasNextPage`.
   */
  async *#walk<TResponse, TNode>(
    from: string | null,
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
  ): AsyncGenerator<TNode> {
    let cursor: string | null = from;
    const firstPage = from === null ? 1 : 2;

    for (let page = firstPage; ; page++) {
      if (page - firstPage >= GitLabApiClient.MAX_PAGES) {
        throw noEndInSight();
      }

      const response = await this.fetchGql<TResponse>(graphqlQuery, { ...variables, after: cursor });
      const connection = selectConnection(response);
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

  /**
   * The same walk, as the array a caller with no use for the stream wanted. Nothing is caught on
   * the way past: an array is where a short answer would be indistinguishable from a complete one,
   * so the walk's refusals have to reach the caller.
   */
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

  /**
   * Every node of a connection whose first page arrived on some other query's answer: that page,
   * and the rest walked from the cursor it ended at.
   *
   * This is the shape a batch leaves behind. Ten records asked for in one document carry ten
   * connections and one cursor variable between them, so none of them can be walked from there. The
   * page rides along for nothing, and only a record that overflowed it costs a request — which is
   * the whole trade: correctness for the accounts that need it, at no price to the ones that do not.
   */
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
