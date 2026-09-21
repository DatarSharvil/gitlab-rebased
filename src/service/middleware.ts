import type { MiddlewareHandler } from 'astro';
import { passageFor } from './gating/gate';

const NOT_KEPT = { 'cache-control': 'no-store' };

export const onRequest: MiddlewareHandler = async ({ request, url }, next) => {
  const passage = await passageFor(request, url);

  if (passage === 'through') return next();
  if (passage === 'unauthorised') return new Response(null, { status: 401, headers: NOT_KEPT });

  return new Response(null, { status: 303, headers: { ...NOT_KEPT, location: passage.unlockAt } });
};
