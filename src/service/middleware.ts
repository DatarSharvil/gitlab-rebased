import type { APIContext, MiddlewareHandler, MiddlewareNext } from 'astro';
import { passageFor } from './gating/gate';
import { correlationIdFrom, inCorrelation } from './logging/correlation';
import { log } from './logging/serviceLog';

const NOT_KEPT = { 'cache-control': 'no-store' };

const MS = 1000;

const gated = async ({ request, url }: APIContext, next: MiddlewareNext): Promise<Response> => {
  const passage = await passageFor(request, url);

  if (passage === 'through') return next();
  if (passage === 'unauthorised') return new Response(null, { status: 401, headers: NOT_KEPT });

  return new Response(null, { status: 303, headers: { ...NOT_KEPT, location: passage.unlockAt } });
};

/** Astro renders a failed request's error page through the middleware again, handing it the same `Request`. */
const correlated = new WeakMap<Request, string>();

export const onRequest: MiddlewareHandler = (context, next) => {
  const { request } = context;
  const already = correlated.get(request);

  if (already !== undefined) return inCorrelation(already, () => gated(context, next));

  const id = correlationIdFrom(request.headers);

  correlated.set(request, id);

  return inCorrelation(id, async () => {
    const started = performance.now();
    const { method } = request;

    const answered = (status: number) => ({
      message: `${method} ${context.routePattern} ${status}`,
      fields: {
        method,
        // LabKit's rule: scheme, host and path. A path here spells a username, so the route's pattern stands in.
        url: `${context.url.origin}${context.routePattern}`,
        status,
        duration_s: Math.round(performance.now() - started) / MS,
      },
    });

    try {
      const response = await gated(context, next);
      const { message, fields } = answered(response.status);

      log.at(response.status >= 500 ? 'ERROR' : 'INFO', message, fields);
      return response;
    } catch (cause) {
      const { message, fields } = answered(500);

      log.failed(message, cause, fields);
      throw cause;
    }
  });
};
