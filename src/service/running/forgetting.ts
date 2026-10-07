import { theStoreHealth } from '../logging/health';
import { type Store, theStore } from '../serving/store';

export const FORGETS_EVERY_MS = 3_600_000;

export const KEPT_FOR_MS = 30 * 86_400_000;

export const runsForgotten = async (store: () => Pick<Store, 'forgetRuns'> = theStore): Promise<void> => {
  setTimeout(() => void runsForgotten(store), FORGETS_EVERY_MS).unref();
  await Promise.resolve()
    .then(() => store().forgetRuns(Date.now() - KEPT_FOR_MS))
    .catch((cause: unknown) => theStoreHealth.failed(cause));
};
