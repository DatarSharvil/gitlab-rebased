import { type Health, theStoreHealth } from '../logging/health';
import type { Store } from '../serving/store';

const NOT_KEPT = { 'cache-control': 'no-store' };

export const HEALTH_PATH = '/up';

export const LIVENESS_PATH = '/live';

export const upFor = async (open: () => Store, health: Health<unknown> = theStoreHealth): Promise<Response> => {
  try {
    await open().reachable();
    health.answered();

    return new Response(null, { status: 200, headers: NOT_KEPT });
  } catch (cause) {
    health.failed(cause);

    return new Response(null, { status: 503, headers: NOT_KEPT });
  }
};

export const alive = (): Response => new Response(null, { status: 200, headers: NOT_KEPT });
