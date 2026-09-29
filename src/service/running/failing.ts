import { failureOf, log } from '../logging/serviceLog';
import { openStore, type Store } from '../serving/store';

// Typed on the declaration, not the arrow: only that form narrows past a call in an importing module.
export const fail: (why: unknown) => never = (why) => {
  log.write('The command stopped', failureOf(why));
  process.exit(1);
};

export const opening = (url: string | undefined): Store => {
  try {
    return openStore(url);
  } catch (why) {
    return fail(why);
  }
};
