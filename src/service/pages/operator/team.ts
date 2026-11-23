import type { APIRoute } from 'astro';
import { batchedBy } from '../../operator/operating';
import { theAdmitting, theRunning } from '../../operator/operators';
import { theStore } from '../../serving/store';

export const POST: APIRoute = async ({ request }) =>
  batchedBy(request, { ...theAdmitting(), running: theRunning, store: theStore, send: fetch });
