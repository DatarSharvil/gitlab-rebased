import { theStoreHealth } from '../logging/health';
import { type Store, theStore } from '../serving/store';

export const FORGETS_EVERY_MS = 3_600_000;

export const KEPT_FOR_MS = 30 * 86_400_000;

export const runsForgotten = async (
  store: () => Pick<Store, 'forgetRuns' | 'closeSeasons'> = theStore,
): Promise<void> => {
  setTimeout(() => void runsForgotten(store), FORGETS_EVERY_MS).unref();
  await Promise.resolve()
    .then(async () => {
      const [held, before] = [store(), Date.now() - KEPT_FOR_MS];

      await held.forgetRuns(before);
      await held.closeSeasons(before);
    })
    .catch((cause: unknown) => theStoreHealth.failed(cause));
};
