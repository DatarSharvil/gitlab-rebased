import { closeSync, openSync, writeSync } from 'node:fs';
import { failureOf, log } from '../logging/serviceLog';
import type { Terminal } from '../serving/serviceAccount';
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

/** The controlling terminal itself: a redirected stdout, a pipe or a container's log cannot reach it. */
export const theTerminal = (): Terminal => {
  const held = openSync('/dev/tty', 'w');

  return { write: (text) => void writeSync(held, text), close: () => closeSync(held) };
};
