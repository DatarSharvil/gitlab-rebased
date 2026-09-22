import { errorChain, logger } from '~/cli/run/logger';
import { openStore, type Store } from '../serving/store';

// Typed on the declaration, not the arrow: only that form narrows past a call in an importing module.
/** One way out, so every failure in these scripts reads alike rather than some of them as a stack trace. */
export const fail: (why: unknown) => never = (why) => {
  for (const line of errorChain(why)) logger.error(line);
  process.exit(1);
};

/** Named no connection, a store says so before it is opened, and that reads like the rest of these. */
export const opening = (url: string | undefined): Store => {
  try {
    return openStore(url);
  } catch (why) {
    return fail(why);
  }
};
