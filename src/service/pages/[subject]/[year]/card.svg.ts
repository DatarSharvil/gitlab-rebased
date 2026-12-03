import type { APIRoute } from 'astro';
import { renderCardSvg } from '~/web/components/rebased/renderShareCard';
import { CARD_SVG } from '~/web/components/sitePages';
import { type ShareCardSources, shareCardFigures } from '~/web/figures/shareCard';
import { answerFor } from '../../../report/answering';

export const GET: APIRoute = async ({ url, request, params, redirect }) => {
  const answer = await answerFor({ url, headers: request.headers }, params.subject ?? '', `${params.year}/${CARD_SVG}`);

  if (answer.kind === 'elsewhere') return redirect(answer.at, 302);
  if (answer.kind === 'unchanged') return new Response(null, { status: 304, headers: answer.headers });
  if (answer.kind === 'nothing') return new Response(null, { status: 404, headers: answer.headers });

  const svg = await renderCardSvg(
    shareCardFigures(answer.served.data as ShareCardSources, answer.served.year, answer.served.provenance.instanceUrl),
  );

  answer.headers.set('content-type', 'image/svg+xml');
  return new Response(svg, { headers: answer.headers });
};
