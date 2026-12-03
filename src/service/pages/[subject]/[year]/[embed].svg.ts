import type { APIRoute } from 'astro';
import { embedded } from '../../../report/embedding';

export const GET: APIRoute = ({ url, request, params }) =>
  embedded({ url, headers: request.headers }, params.subject ?? '', `${params.year}/${params.embed}.svg`);
