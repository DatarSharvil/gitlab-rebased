import { theStoreHealth } from '../logging/health';
import { type Sessions, theStore } from '../serving/store';

export const LAPSES_EVERY_MS = 600_000;

export const sessionsLapsed = async (sessions: () => Pick<Sessions, 'lapse'> = theStore): Promise<void> => {
  setTimeout(() => void sessionsLapsed(sessions), LAPSES_EVERY_MS).unref();
  await Promise.resolve()
    .then(() => sessions().lapse(Date.now()))
    .catch((cause: unknown) => theStoreHealth.failed(cause));
};
