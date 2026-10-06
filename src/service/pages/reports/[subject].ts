import type { APIRoute } from 'astro';
import { theStore } from '../../serving/store';

export const GET: APIRoute = async ({ params }) => {
  const subject = params.subject ?? '';
  const years = await theStore().yearsFor(subject);

  return Response.json({ subject, years }, { headers: { 'cache-control': 'no-cache' } });
};
