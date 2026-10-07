import type { APIRoute } from 'astro';
import { passwordHeld } from '../../gating/gate';
import { queuedBy, type Running } from '../../operator/operating';
import { theRunQueue } from '../../running/queue';
import { theServiceAccount } from '../../serving/serviceAccount';

const running = async (): Promise<Running | undefined> => {
  const account = await theServiceAccount();
  const queue = await theRunQueue();

  return queue === undefined || 'withheld' in account ? undefined : { queue, instanceUrl: account.instanceUrl };
};

export const POST: APIRoute = async ({ request }) => queuedBy(request, { password: passwordHeld(), running });
