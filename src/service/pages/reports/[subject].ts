import type { APIRoute } from 'astro';
import { theSides } from '../../serving/sides';

export const GET: APIRoute = async ({ params }) => {
  const subject = params.subject ?? '';
  const years = await theSides().reading.yearsOf(subject);

  return Response.json({ subject, years }, { headers: { 'cache-control': 'no-cache' } });
};
