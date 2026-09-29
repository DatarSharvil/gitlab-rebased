import { AsyncLocalStorage } from 'node:async_hooks';
import type { CallScope } from './census';

export const asyncLocalScope = (): CallScope => {
  const inFlight = new AsyncLocalStorage<string>();

  return {
    run: (processor, work) => inFlight.run(processor, work),
    current: () => inFlight.getStore(),
  };
};
