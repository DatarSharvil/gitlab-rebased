import { ROOT_CONTEXT, type Span, SpanKind, SpanStatusCode, type Tracer, trace } from '@opentelemetry/api';
import { ApiRequestError } from '~/cli/run/request_failure';
import type { Events } from '../logging/events';
import { METHODS } from '../metrics/meters';

const SERVER_ERROR = 500;

export type Api = 'GraphQL' | 'REST';

export interface GatherTrace {
  inProcessor<T>(processor: string, work: () => Promise<T>): Promise<T>;
  sending<T>(api: Api, processor: string, resends: number, send: () => Promise<T>): Promise<T>;
  ended(outcome: Events['Gather ended']['outcome']): void;
}

/** Every attribute a span carries is set here: GitLab Observability shows each to every Developer of `gitlab-org`. */
export interface Spans {
  answering(route: string, method: string, answer: () => Promise<Response>): Promise<Response>;
  gather(): GatherTrace;
}

const failed = (span: Span): Span => span.setStatus({ code: SpanStatusCode.ERROR });

const within = async <T>(span: Span, work: () => Promise<T>): Promise<T> => {
  try {
    return await work();
  } catch (cause) {
    failed(span);
    if (cause instanceof ApiRequestError && cause.status !== undefined) {
      span.setAttribute('http.response.status_code', cause.status);
    }
    throw cause;
  } finally {
    span.end();
  }
};

const gatherTrace = (tracer: Tracer): GatherTrace => {
  const run = tracer.startSpan('gather');
  const processors = new Map<string, Span>();
  const under = (parent: Span) => trace.setSpan(ROOT_CONTEXT, parent);

  return {
    inProcessor: (processor, work) => {
      const span = tracer.startSpan(processor, { attributes: { 'rebased.processor': processor } }, under(run));

      processors.set(processor, span);
      return within(span, work);
    },
    sending: (api, processor, resends, send) => {
      const attributes = {
        'rebased.processor': processor,
        ...(resends > 0 && { 'http.request.resend_count': resends }),
      };
      const parent = processors.get(processor) ?? run;

      return within(tracer.startSpan(api, { kind: SpanKind.CLIENT, attributes }, under(parent)), send);
    },
    ended: (outcome) => {
      run.setAttribute('rebased.gather.outcome', outcome);
      if (outcome === 'stopped') failed(run);
      run.end();
    },
  };
};

export const spans = (tracer: Tracer): Spans => ({
  answering: async (route, method, answer) => {
    const known = METHODS.has(method) ? method : undefined;
    const span = tracer.startSpan(`${known ?? 'HTTP'} ${route}`, {
      kind: SpanKind.SERVER,
      attributes: { 'http.route': route, 'http.request.method': known ?? '_OTHER' },
    });

    try {
      const answered = await answer();

      span.setAttribute('http.response.status_code', answered.status);
      if (answered.status >= SERVER_ERROR) failed(span);
      return answered;
    } catch (cause) {
      failed(span).setAttribute('http.response.status_code', SERVER_ERROR);
      throw cause;
    } finally {
      span.end();
    }
  },
  gather: () => gatherTrace(tracer),
});

export const theSpans = spans(trace.getTracer('rebased'));
