import type { APIContext, MiddlewareHandler, MiddlewareNext } from 'astro';
import type { PagePath } from '~/web/projections/pageData';
import { aPathHere } from './authorising/authorisation';
import { applicationOffered } from './authorising/registration';
import { passageFor } from './gating/gate';
import { correlationIdFrom, inCorrelation } from './logging/correlation';
import type { Events } from './logging/events';
import { failureOf, log, scrubbed } from './logging/serviceLog';
import { countedVisit } from './measuring/counting';
import { theMeters } from './metrics/meters';
import { theStore } from './serving/store';
import { fromThisOrigin } from './writing/admitting';

const NOT_KEPT = { 'cache-control': 'no-store' };

const SERVER_ERROR = 500;

const MS = 1000;

const gated = async ({ request, url }: APIContext, next: MiddlewareNext): Promise<Response> => {
  const passage = await passageFor(request, url);

  if (passage === 'through') {
    return fromThisOrigin(request) ? next() : new Response(null, { status: 403, headers: NOT_KEPT });
  }
  if (passage === 'unauthorised') return new Response(null, { status: 401, headers: NOT_KEPT });

  return new Response(null, {
    status: 303,
    headers: { ...NOT_KEPT, location: aPathHere(passage.unlockAt, url.origin) },
  });
};

/** Astro renders a failed request's error page through the middleware again, handing it the same `Request`. */
const correlated = new WeakMap<Request, string>();

export const renderedPages = new WeakMap<Request, PagePath>();

const failure = ({ request, routePattern }: APIContext, cause: unknown): Events['Request failed'] => ({
  route: routePattern,
  method: request.method,
  status: SERVER_ERROR,
  ...failureOf(cause),
  stack: cause instanceof Error && cause.stack !== undefined ? scrubbed(cause.stack) : undefined,
});

const answered = async (context: APIContext, next: MiddlewareNext): Promise<Response> => {
  try {
    return await gated(context, next);
  } catch (cause) {
    log.write('Request failed', failure(context, cause));
    // Astro logs a failure handed to it, and shows it in the dev overlay.
    if (import.meta.env.DEV) throw cause;
    return new Response(null, { status: SERVER_ERROR, headers: NOT_KEPT });
  }
};

export const onRequest: MiddlewareHandler = (context, next) => {
  const { request } = context;
  const already = correlated.get(request);

  if (already !== undefined) return inCorrelation(already, () => gated(context, next));

  const id = correlationIdFrom(request.headers);

  correlated.set(request, id);

  return inCorrelation(id, async () => {
    const started = performance.now();
    const answer = await answered(context, next);

    const seconds = (performance.now() - started) / MS;

    theMeters.answered(context.routePattern, request.method, answer.status, seconds, renderedPages.get(request));
    void countedVisit(context, answer.status, () => ({
      application: applicationOffered(),
      sessions: theStore(),
      store: theStore(),
    }));
    return answer;
  });
};
