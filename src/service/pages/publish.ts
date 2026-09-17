import type { APIRoute } from 'astro';
import { applicationOffered } from '../authorising/registration';
import { accepted } from '../publish/accepting';
import { whoIsSending } from '../serving/viewing';

/**
 * Where a report arrives, whatever produced it — the command line, a gather in a browser, an agent
 * later. One route, so what arrives is authorised and checked once however it got here, and the
 * page it is served at is the same page either way.
 */
export const POST: APIRoute = async ({ request }) => {
  const sender = await whoIsSending(applicationOffered(), request.headers);
  const { status, body } = await accepted(await request.json().catch(() => undefined), sender);

  // A write, and an answer about one sender's own report: there is nothing here for a cache to keep.
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
};
