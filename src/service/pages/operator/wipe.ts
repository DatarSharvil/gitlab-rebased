import type { APIRoute } from 'astro';
import { passwordHeld } from '../../gating/gate';
import { wipedBy } from '../../operator/operating';
import { theRunQueue } from '../../running/queue';
import { theStore } from '../../serving/store';

const holding = async () => ({ store: theStore(), queue: await theRunQueue() });

export const POST: APIRoute = async ({ request }) => wipedBy(request, { password: passwordHeld(), holding });
