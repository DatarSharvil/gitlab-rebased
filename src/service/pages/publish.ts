import type { APIRoute } from 'astro';
import { applicationOffered } from '../authorising/registration';
import { accepted } from '../publish/accepting';
import { whoIsSending } from '../serving/viewing';

export const POST: APIRoute = async ({ request }) => {
  const sender = await whoIsSending(applicationOffered(), request.headers);
  const { status, body } = await accepted(await request.json().catch(() => undefined), sender);

  // A write, and an answer about one sender's own report: there is nothing here for a cache to keep.
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
};
