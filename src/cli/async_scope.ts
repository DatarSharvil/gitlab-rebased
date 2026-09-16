import { AsyncLocalStorage } from 'node:async_hooks';
import type { CallScope } from './census';

/** Node's async context, which is the only kind node has: a browser is handed `UNSCOPED` instead. */
export const asyncLocalScope = (): CallScope => {
  const inFlight = new AsyncLocalStorage<string>();

  return {
    run: (processor, work) => inFlight.run(processor, work),
    current: () => inFlight.getStore(),
  };
};
