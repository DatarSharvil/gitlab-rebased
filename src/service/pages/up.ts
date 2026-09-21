import type { APIRoute } from 'astro';
import { yearsFor } from '../serving/reports';

export const GET: APIRoute = async () => {
  try {
    await yearsFor('');

    return new Response(null, { status: 200, headers: { 'cache-control': 'no-store' } });
  } catch {
    return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
};
