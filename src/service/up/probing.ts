import { type Health, theStoreHealth } from '../logging/health';
import type { Store } from '../serving/store';

/** Answered for a store that is there and refused for one that is not, so a probe never passes blind. */
export const upFor = async (open: () => Store, health: Health<unknown> = theStoreHealth): Promise<Response> => {
  const kept = { 'cache-control': 'no-store' };

  try {
    // Opened in here, not handed in: naming no connection throws, and that is a probe's answer too.
    await open().reachable();
    health.answered();

    return new Response(null, { status: 200, headers: kept });
  } catch (cause) {
    health.failed(cause);

    return new Response(null, { status: 503, headers: kept });
  }
};
