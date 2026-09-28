import type { APIContext, MiddlewareHandler, MiddlewareNext } from 'astro';
import { applicationOffered } from './authorising/registration';
import { passageFor } from './gating/gate';
import { correlationIdFrom, inCorrelation } from './logging/correlation';
import type { Events } from './logging/events';
import { failureOf, log, scrubbed } from './logging/serviceLog';
import { theMeters } from './metrics/meters';
import { theStore } from './serving/store';
import { carriesLegacy } from './session/jar';
import { adopting } from './session/signing';
import { fromThisOrigin } from './writing/admitting';

const NOT_KEPT = { 'cache-control': 'no-store' };

const SERVER_ERROR = 500;

const MS = 1000;

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
  'cross-origin-opener-policy': 'same-origin',
};

const POLICY = 'content-security-policy';

const NO_FRAMING = "frame-ancestors 'none'";

const stamp = (headers: Headers): void => {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  if (!headers.has(POLICY)) headers.set(POLICY, NO_FRAMING);
};

const secured = (answer: Response): Response => {
  try {
    stamp(answer.headers);
    return answer;
  } catch {
    // `Response.redirect()` and `fetch()` hand back headers the Fetch standard makes immutable.
    const copy = new Response(answer.body, answer);

    stamp(copy.headers);
    return copy;
  }
};

const gated = async ({ request, url }: APIContext, next: MiddlewareNext): Promise<Response> => {
  const passage = await passageFor(request, url);

  if (passage === 'through') {
    if (!fromThisOrigin(request)) return new Response(null, { status: 403, headers: NOT_KEPT });

    const adopted = carriesLegacy(request.headers)
      ? await adopting(request, { application: applicationOffered(), sessions: theStore() })
      : undefined;

    return adopted ?? next();
  }
  if (passage === 'unauthorised') return new Response(null, { status: 401, headers: NOT_KEPT });

  return new Response(null, { status: 303, headers: { ...NOT_KEPT, location: passage.unlockAt } });
};

/** Astro renders a failed request's error page through the middleware again, handing it the same `Request`. */
const correlated = new WeakMap<Request, string>();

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

  if (already !== undefined) return inCorrelation(already, async () => secured(await gated(context, next)));

  const id = correlationIdFrom(request.headers);

  correlated.set(request, id);

  return inCorrelation(id, async () => {
    const started = performance.now();
    const answer = secured(await answered(context, next));

    theMeters.answered(context.routePattern, request.method, answer.status, (performance.now() - started) / MS);
    return answer;
  });
};
