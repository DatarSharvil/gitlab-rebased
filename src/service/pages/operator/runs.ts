import type { APIRoute } from 'astro';
import { queuedBy } from '../../operator/operating';
import { theAdmitting, theRunning } from '../../operator/operators';

export const POST: APIRoute = async ({ request }) => queuedBy(request, { ...theAdmitting(), running: theRunning });
