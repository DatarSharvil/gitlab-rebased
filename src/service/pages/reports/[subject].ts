import type { APIRoute } from 'astro';
import { yearsFor } from '../../serving/reports';

export const GET: APIRoute = async ({ params }) => {
  const subject = params.subject ?? '';
  const years = await yearsFor(subject);

  return Response.json({ subject, years }, { headers: { 'cache-control': 'no-cache' } });
};
