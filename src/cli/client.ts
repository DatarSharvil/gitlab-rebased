import { GraphQLClient } from 'graphql-request';
import { z } from 'zod';
import type { Budget } from './run/batching';
import type { Logger } from './run/logger';
import {
  ApiRequestError,
  LimitTooLong,
  type OperationAnswer,
  operationFailure,
  requestFailure,
  requestLabel,
} from './run/request_failure';
import { TruncationTally, truncationsIn } from './run/truncation';
import { UnreachableTally, unreachableStatus } from './unreachable';

/** A batch of ids longer than a page comes back a page short, so whatever sizes a batch reads this too. */
export const CONNECTION_PAGE = 100;

export const PAGE_AFTER_A_TIMEOUT = CONNECTION_PAGE / 2;

// The Events API sends no X-Next-Page past page 101, though page 102 still has rows (gitlab.com, 2026-10-21).
export const LAST_NEXT_PAGE = 101;

export const wholeConnection = <TNode>(nodes: TNode[]): Connection<TNode> => ({
  nodes,
  pageInfo: { hasNextPage: false, endCursor: null },
});

export interface Connection<TNode> {
  count?: number;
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

export type Heard = (headers: Headers) => void;

export interface Operation {
  readonly query: string;
  readonly variables: Record<string, unknown>;
}

export type Answered = { readonly data: unknown } | { readonly error: ApiRequestError };

export const charactersIn = (operations: readonly Operation[]): number =>
  operations.reduce((total, { query }) => total + query.length, 0);

export interface GitLabTransport {
  gql<T>(query: string, variables: Record<string, unknown>, signal: AbortSignal, heard?: Heard): Promise<T>;
  envelope(operations: readonly Operation[], signal: AbortSignal, heard?: Heard): Promise<Answered[]>;
  rest<T>(url: string, signal: AbortSignal, auth: TokenAuth, heard?: Heard): Promise<T>;
}

export type GitLabRequest =
  | { readonly gql: string; readonly variables: Record<string, unknown> }
  | { readonly envelope: readonly Operation[] }
  | { readonly rest: string; readonly auth: TokenAuth };

export type Around = <T>(
  send: (signal: AbortSignal) => Promise<T>,
  signal: AbortSignal,
  request: GitLabRequest,
) => Promise<T>;

export const around = (transport: GitLabTransport, each: Around): GitLabTransport => ({
  gql: (query, variables, signal, heard) =>
    each((sent) => transport.gql(query, variables, sent, heard), signal, { gql: query, variables }),
  envelope: (operations, signal, heard) =>
    each((sent) => transport.envelope(operations, sent, heard), signal, { envelope: operations }),
  rest: (url, signal, auth, heard) =>
    each((sent) => transport.rest(url, sent, auth, heard), signal, { rest: url, auth }),
});

export const responseStatus = (error: unknown): number | undefined => {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof ApiRequestError ? cause.status : undefined;
};

export const serverFailed = (error: unknown): boolean => (responseStatus(error) ?? 0) >= 500;

/** The range, not a list: one statement timeout arrives as `503` or `500`. `501` is permanent, RFC 9110 §15.6.2. */
const statusIsRetryable = (status: number): boolean => status >= 500 && status !== 501;

const everyErrorSays = (error: unknown, said: RegExp): boolean =>
  error instanceof ApiRequestError &&
  error.graphQLErrors.length > 0 &&
  error.graphQLErrors.every(({ message }) => said.test(message));

// graphql-ruby's `Schema::Timeout`, inside a `200`: asked again as it was, GitLab times out again.
const fieldsTimedOut = (error: unknown): boolean => everyErrorSays(error, /^Timeout on /);

// A statement timeout, which GitLab's GraphQL answers `503`: asked again as it was, it is sometimes answered.
const statementTimedOut = (error: unknown): boolean => everyErrorSays(error, /^Request timed out\. /);

// GitLab sums an envelope's complexity and, over its limit, answers this for every operation in it.
const TOO_COMPLEX = /^Query has complexity of \d+, which exceeds max complexity of \d+/;

const overComplexity = (answer: Answered): answer is { error: ApiRequestError } =>
  'error' in answer && answer.error.graphQLErrors.some(({ message }) => TOO_COMPLEX.test(message));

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
  const endpoint = `${instanceUrl}/api/graphql`;
  const gqlClient = new GraphQLClient(endpoint, {
    headers: carrying('private-token'),
  });

  return {
    async gql<T>(query: string, variables: Record<string, unknown>, signal: AbortSignal, heard?: Heard): Promise<T> {
      try {
        const { data, headers } = await gqlClient.rawRequest<T>({ query, variables, signal });

        heard?.(headers);
        return data;
      } catch (error) {
        throw await requestFailure({ gql: error });
      }
    },

    async envelope(operations: readonly Operation[], signal: AbortSignal, heard?: Heard): Promise<Answered[]> {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { ...carrying('private-token'), 'content-type': 'application/json' },
        body: JSON.stringify(operations),
        signal,
      });

      if (!response.ok) {
        throw await requestFailure({ rest: response });
      }

      heard?.(response.headers);
      const answers = (await response.json()) as OperationAnswer[];
      return answers.map(({ data, errors }) =>
        errors?.length ? { error: operationFailure({ status: response.status, errors }) } : { data },
      );
    },

    async rest<T>(url: string, signal: AbortSignal, auth: TokenAuth, heard?: Heard): Promise<T> {
      const response = await fetch(url, {
        headers: carrying(auth),
        signal,
      });

      if (!response.ok) {
        throw await requestFailure({ rest: response });
      }

      heard?.(response.headers);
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

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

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

  /** GitLab.com sums an envelope's query text, whitespace included, and answers 422 past this. Measured 2026-10-20. */
  static readonly ENVELOPE_CHARACTERS = 10_000;

  constructor(logger: Logger, transport: GitLabTransport) {
    this.#logger = logger;
    this.#transport = transport;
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

  async fetchEnvelope(operations: readonly Operation[]): Promise<Answered[]> {
    const characters = charactersIn(operations);
    if (characters > GitLabApiClient.ENVELOPE_CHARACTERS) {
      throw new Error(
        `An envelope of ${characters} characters is over the ${GitLabApiClient.ENVELOPE_CHARACTERS} GitLab takes`,
      );
    }

    return this.#fetch(requestLabel({ envelope: operations }), async (signal) => {
      const answered = await this.#transport.envelope(operations, signal);
      const refused = answered.find(overComplexity);
      if (refused) throw refused.error;
      return answered;
    });
  }

  fetchRest<T>(url: string, auth: TokenAuth = 'private-token'): Promise<T> {
    return this.#fetch(requestLabel({ rest: url }), (signal) => this.#transport.rest<T>(url, signal, auth));
  }

  async drainPages<TNode>(
    url: string,
    canAskForLess = false,
    budget?: Budget<TNode>,
  ): Promise<{ nodes: TNode[]; stopped: boolean }> {
    const label = requestLabel({ rest: url });
    const paged = new URL(url);
    const nodes: TNode[] = [];
    const outOfTime = (error: unknown) => canAskForLess && error instanceof ApiRequestError && error.status === 500;

    for (let page = '1'; ; ) {
      if (Number(page) > GitLabApiClient.MAX_PAGES) {
        throw new Error(
          `The walk of ${label} exceeded ${GitLabApiClient.MAX_PAGES} pages without an X-Next-Page empty`,
        );
      }
      let next = '';
      let total = '';
      paged.searchParams.set('page', page);
      const asked = paged.href;

      let answered: TNode[];
      try {
        answered = await this.#fetch(
          label,
          (signal) =>
            this.#transport.rest<TNode[]>(asked, signal, 'private-token', (headers) => {
              next = headers.get('x-next-page') ?? '';
              total = headers.get('x-total') ?? '';
            }),
          outOfTime,
        );
      } catch (error) {
        if (nodes.length === 0 || !serverFailed(error)) throw error;
        return { nodes, stopped: true };
      }
      nodes.push(...answered);
      if (page === '1' && total !== '') budget?.bound(Number(total));
      for (const node of answered) {
        if (await budget?.hold(node)) return { nodes, stopped: false };
      }
      if (next === '') return { nodes, stopped: Number(page) >= LAST_NEXT_PAGE };
      page = next;
    }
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
    budget?: Budget<TNode>,
  ): Promise<TNode[]> {
    const nodes: TNode[] = [];
    const counted = (response: TResponse) => {
      const connection = selectConnection(response);
      if (connection?.count !== undefined) budget?.bound(connection.count);
      return connection;
    };
    const walk = this.walkConnection<TResponse, TNode>(graphqlQuery, variables, counted, pageSize);
    for await (const node of walk) {
      nodes.push(node);
      if (await budget?.hold(node)) break;
    }
    return nodes;
  }

  async completeConnection<TResponse, TNode>(
    first: Connection<TNode> | null | undefined,
    graphqlQuery: string,
    variables: Record<string, unknown>,
    selectConnection: (response: TResponse) => Connection<TNode> | null | undefined,
    pageSize?: number,
  ): Promise<TNode[]> {
    if (!first) {
      return [];
    }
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

  async #fetch<T>(
    label: string,
    request: (signal: AbortSignal) => Promise<T>,
    outOfTime: (error: unknown) => boolean = statementTimedOut,
  ): Promise<T> {
    let attempts = 0;
    let lastError: unknown;

    while (attempts < GitLabApiClient.MAX_ATTEMPTS) {
      try {
        return await this.#semaphore.run(() => request(AbortSignal.timeout(GitLabApiClient.REQUEST_TIMEOUT_MS)));
      } catch (error) {
        if (fieldsTimedOut(error) || (outOfTime(error) && outOfTime(lastError))) {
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

    const exponentialDelay = Math.min(GitLabApiClient.BASE_DELAY_MS * 2 ** attempt, GitLabApiClient.MAX_DELAY_MS);

    return exponentialDelay + Math.random() * 1000;
  }
}
