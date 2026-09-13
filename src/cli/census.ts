import { AsyncLocalStorage } from 'node:async_hooks';
import type { GitLabTransport } from './client';

/**
 * Which processor is in flight, and so which one a request going out now is charged to. Async
 * context rather than a variable, because a processor's requests overlap each other and the
 * clients two of them share: the charge has to follow the call, not the clock.
 */
const inFlight = new AsyncLocalStorage<string>();

/** What a request issued outside every processor is charged to, so none goes uncounted. */
export const UNATTRIBUTED = '(outside any processor)';

/** Names the processor every request issued inside `work` is charged to. */
export const processing = <T>(processor: string, work: () => Promise<T>): Promise<T> => inFlight.run(processor, work);

export interface ProcessorRequests {
  readonly processor: string;
  readonly requests: number;
}

/**
 * How many API requests a run made, and which processor made each of them.
 *
 * It counts at the transport, which is below the client's retry loop, so an attempt that failed and
 * was sent again counts twice — as it does against the instance and against the clock. Counting
 * calls to the client instead would report a run as cheaper the worse the instance answering it
 * behaved.
 */
export class RequestCensus {
  readonly #charged = new Map<string, number>();

  #charge(): void {
    const processor = inFlight.getStore() ?? UNATTRIBUTED;
    this.#charged.set(processor, (this.#charged.get(processor) ?? 0) + 1);
  }

  /** The same transport, with everything it carries charged to the processor in flight. */
  counting(transport: GitLabTransport): GitLabTransport {
    return {
      gql: <T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> => {
        this.#charge();
        return transport.gql<T>(query, variables, signal);
      },
      rest: <T>(url: string, signal: AbortSignal): Promise<T> => {
        this.#charge();
        return transport.rest<T>(url, signal);
      },
    };
  }

  /** What each processor asked for, the heaviest first. Ties go by name, so the order is stable. */
  byProcessor(): ProcessorRequests[] {
    return [...this.#charged]
      .map(([processor, requests]) => ({ processor, requests }))
      .sort((one, other) => other.requests - one.requests || (one.processor < other.processor ? -1 : 1));
  }

  /** Every request the run issued, however it was charged. */
  get total(): number {
    return [...this.#charged.values()].reduce((sum, requests) => sum + requests, 0);
  }
}
