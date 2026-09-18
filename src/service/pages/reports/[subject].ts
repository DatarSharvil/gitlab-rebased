import type { APIRoute } from 'astro';
import { yearsFor } from '../../serving/reports';

export const GET: APIRoute = ({ params }) => {
  const subject = params.subject ?? '';

  return Response.json({ subject, years: yearsFor(subject) }, { headers: { 'cache-control': 'no-cache' } });
};
