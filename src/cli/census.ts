import { around, type GitLabTransport } from './client';
import { requestLabel } from './run/request_failure';

type Pausing = (transport: GitLabTransport) => GitLabTransport;

export const UNATTRIBUTED = '(outside any processor)';

export interface CallScope {
  run<T>(processor: string, work: () => Promise<T>): Promise<T>;
  current(): string | undefined;
}

export const UNSCOPED: CallScope = {
  run: (_processor, work) => work(),
  current: () => undefined,
};

export interface ProcessorRequests {
  readonly processor: string;
  readonly requests: number;
  readonly operations: Readonly<Record<string, number>>;
}

type Counted = readonly [name: string, requests: number];

const mostFirst = ([one, oneCount]: Counted, [other, otherCount]: Counted): number =>
  otherCount - oneCount || (one < other ? -1 : 1);

export class RequestCensus {
  readonly #charged = new Map<string, Map<string, number>>();
  readonly #scope: CallScope;
  #asked = 0;
  #sent = 0;

  constructor(scope: CallScope) {
    this.#scope = scope;
  }

  #charge(operation: string): void {
    const processor = this.#scope.current() ?? UNATTRIBUTED;
    this.#asked++;
    const operations = this.#charged.get(processor) ?? new Map<string, number>();
    operations.set(operation, (operations.get(operation) ?? 0) + 1);
    this.#charged.set(processor, operations);
  }

  counting(transport: GitLabTransport, pausing: Pausing = (sent) => sent): GitLabTransport {
    const sent = around(transport, (send, signal) => {
      this.#sent++;
      return send(signal);
    });

    return around(pausing(sent), (send, signal, request) => {
      this.#charge(requestLabel(request));
      return send(signal);
    });
  }

  byProcessor(): ProcessorRequests[] {
    return [...this.#charged]
      .map(([processor, counted]) => ({
        processor,
        requests: [...counted.values()].reduce((total, requests) => total + requests, 0),
        operations: Object.fromEntries([...counted].sort(mostFirst)),
      }))
      .sort((one, other) => mostFirst([one.processor, one.requests], [other.processor, other.requests]));
  }

  get total(): number {
    return this.#asked;
  }

  get repeated(): number {
    return this.#sent - this.#asked;
  }
}
