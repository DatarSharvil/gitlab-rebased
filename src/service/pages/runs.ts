import type { APIRoute } from 'astro';
import { applicationOffered } from '../authorising/registration';
import { type Asking, askForARun, runAsked } from '../running/asking';
import { theRunQueue } from '../running/queue';
import { theStore } from '../serving/store';

const asking = async (): Promise<Asking> => ({
  application: applicationOffered(),
  sessions: theStore(),
  reports: theStore(),
  queue: await theRunQueue(),
});

export const POST: APIRoute = async ({ request }) => askForARun(request, await asking());

export const GET: APIRoute = async ({ request }) => runAsked(request, await asking());
