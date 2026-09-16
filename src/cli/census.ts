import type { GitLabTransport, TokenAuth } from './client';

export const UNATTRIBUTED = '(outside any processor)';

/**
 * Whose call a request is, while calls overlap. Async context is the runtime's own — node has
 * `AsyncLocalStorage`, a browser has nothing like it — so a run is handed one rather than reaching
 * for either.
 */
export interface CallScope {
  run<T>(processor: string, work: () => Promise<T>): Promise<T>;
  /** Whoever `run` is inside, however many awaits down. */
  current(): string | undefined;
}

/** All a runtime with no async context can honestly say, which is that it does not know. */
export const UNSCOPED: CallScope = {
  run: (_processor, work) => work(),
  current: () => undefined,
};

export interface ProcessorRequests {
  readonly processor: string;
  readonly requests: number;
}

/** Counts at the transport, below the retry loop, so a re-sent attempt counts twice, as it does at the instance. */
export class RequestCensus {
  readonly #charged = new Map<string, number>();
  readonly #scope: CallScope;

  constructor(scope: CallScope) {
    this.#scope = scope;
  }

  #charge(): void {
    const processor = this.#scope.current() ?? UNATTRIBUTED;
    this.#charged.set(processor, (this.#charged.get(processor) ?? 0) + 1);
  }

  counting(transport: GitLabTransport): GitLabTransport {
    return {
      gql: <T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> => {
        this.#charge();
        return transport.gql<T>(query, variables, signal);
      },
      rest: <T>(url: string, signal: AbortSignal, auth: TokenAuth): Promise<T> => {
        this.#charge();
        return transport.rest<T>(url, signal, auth);
      },
    };
  }

  byProcessor(): ProcessorRequests[] {
    return [...this.#charged]
      .map(([processor, requests]) => ({ processor, requests }))
      .sort((one, other) => other.requests - one.requests || (one.processor < other.processor ? -1 : 1));
  }

  get total(): number {
    return [...this.#charged.values()].reduce((sum, requests) => sum + requests, 0);
  }
}
