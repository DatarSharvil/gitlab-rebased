import type { APIRoute } from 'astro';
import { renderShareCard } from '~/web/components/rebased/renderShareCard';
import { SHARE_CARD } from '~/web/components/sitePages';
import { type ShareCardSources, shareCardFigures } from '~/web/figures/shareCard';
import { answerFor } from '../../../report/answering';

export const GET: APIRoute = async ({ url, request, params, redirect }) => {
  const answer = await answerFor(
    { url, headers: request.headers },
    params.subject ?? '',
    `${params.year}/${SHARE_CARD}`,
  );

  if (answer.kind === 'elsewhere') return redirect(answer.at, 302);
  if (answer.kind === 'unchanged') return new Response(null, { status: 304, headers: answer.headers });
  if (answer.kind === 'nothing') return new Response(null, { status: 404, headers: answer.headers });

  const png = await renderShareCard(
    shareCardFigures(answer.served.data as ShareCardSources, answer.served.year, answer.served.provenance.instanceUrl),
  );

  answer.headers.set('content-type', 'image/png');
  return new Response(new Uint8Array(png), { headers: answer.headers });
};
