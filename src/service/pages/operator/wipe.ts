import type { APIRoute } from 'astro';
import { wipedBy } from '../../operator/operating';
import { theAdmitting } from '../../operator/operators';
import { theRunQueue } from '../../running/queue';
import { theStore } from '../../serving/store';

const holding = async () => ({ store: theStore(), queue: await theRunQueue() });

export const POST: APIRoute = async ({ request }) => wipedBy(request, { ...theAdmitting(), holding });
