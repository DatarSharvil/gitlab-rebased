import type { Events } from './events';
import { failureOf, log } from './serviceLog';

export interface Health<Why> {
  failed(why: Why): void;
  answered(): void;
}

const MS = 1000;

const dependencyHealth = <Why>(
  stopped: (why: Why) => void,
  resumed: (secondsOut: number) => void,
  now: () => number,
): Health<Why> => {
  let outSince: number | undefined;

  return {
    failed: (why) => {
      if (outSince !== undefined) return;
      outSince = now();
      stopped(why);
    },
    answered: () => {
      if (outSince === undefined) return;
      const out = now() - outSince;

      outSince = undefined;
      resumed(Math.round(out) / MS);
    },
  };
};

export const storeHealth = (now: () => number = Date.now): Health<unknown> =>
  dependencyHealth(
    (cause) => log.write('Store stopped answering', failureOf(cause)),
    (seconds_out) => log.write('Store answering again', { seconds_out }),
    now,
  );

export type InstanceFailure = Events['Instance stopped answering']['reason'];

export const instanceHealth = (now: () => number = Date.now): Health<InstanceFailure> =>
  dependencyHealth(
    (reason) => log.write('Instance stopped answering', { reason }),
    (seconds_out) => log.write('Instance answering again', { seconds_out }),
    now,
  );

export const tracesHealth = (now: () => number = Date.now): Health<unknown> =>
  dependencyHealth(
    (cause) => log.write('Traces not exported', failureOf(cause)),
    (seconds_out) => log.write('Traces exported again', { seconds_out }),
    now,
  );

/** Runway runs the service as one instance, so the process can hold each dependency's health. */
export const theStoreHealth = storeHealth();

export const theInstanceHealth = instanceHealth();

export const theTracesHealth = tracesHealth();
