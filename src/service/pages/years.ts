import type { APIRoute } from 'astro';
import { applicationOffered } from '../authorising/registration';
import { theRunQueue } from '../running/queue';
import { theStore } from '../serving/store';
import { type TakingDown, takeDownAYear, yearsYouHold } from '../years/takingDown';

const takingDown = async (): Promise<TakingDown> => ({
  application: applicationOffered(),
  sessions: theStore(),
  store: theStore(),
  queue: await theRunQueue(),
});

export const GET: APIRoute = async ({ request }) => yearsYouHold(request, await takingDown());

export const DELETE: APIRoute = async ({ request }) => takeDownAYear(request, await takingDown());
