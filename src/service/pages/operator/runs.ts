import type { APIRoute } from 'astro';
import { queuedBy, type Running } from '../../operator/operating';
import { theAdmitting } from '../../operator/operators';
import { theRunQueue } from '../../running/queue';
import { theServiceAccount } from '../../serving/serviceAccount';

const running = async (): Promise<Running | undefined> => {
  const account = await theServiceAccount();
  const queue = await theRunQueue();

  return queue === undefined || 'withheld' in account ? undefined : { queue, instanceUrl: account.instanceUrl };
};

export const POST: APIRoute = async ({ request }) => queuedBy(request, { ...theAdmitting(), running });
