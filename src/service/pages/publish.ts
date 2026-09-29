import type { APIRoute } from 'astro';
import { applicationOffered } from '../authorising/registration';
import { accepted } from '../publish/accepting';
import { askingAs } from '../publish/checking';
import { theStore } from '../serving/store';
import { whoIsSending } from '../serving/viewing';
import { A_REPORT, refusedUnread } from '../writing/admitting';

export const POST: APIRoute = async ({ request }) => {
  const unread = refusedUnread(request, A_REPORT);

  if (unread !== undefined) return unread;

  const application = applicationOffered();
  const sender = await whoIsSending(application, request.headers);
  const { status, body } = await accepted(
    () => request.json().catch(() => undefined),
    sender,
    theStore(),
    Date.now(),
    askingAs(application, request.headers),
  );

  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
};
