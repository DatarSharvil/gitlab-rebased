import type { APIRoute } from 'astro';
import { REPORT_FILE } from '~/shared/pulling';
import { answerFor } from '../../../report/answering';

export const GET: APIRoute = async ({ url, request, params, redirect }) => {
  const answer = await answerFor(
    { url, headers: request.headers },
    params.subject ?? '',
    `${params.year}/${REPORT_FILE}`,
  );

  if (answer.kind === 'elsewhere') return redirect(answer.at, 302);
  if (answer.kind === 'unchanged') return new Response(null, { status: 304, headers: answer.headers });
  if (answer.kind !== 'report') return new Response(null, { status: 404, headers: answer.headers });

  answer.headers.set('content-type', 'application/json');
  return new Response(JSON.stringify(answer.pulled), { headers: answer.headers });
};
