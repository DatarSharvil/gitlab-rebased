import type { ShallowRef } from 'vue';
import { onScopeDispose, shallowRef } from 'vue';

// Astro renders a page on the server before any island hydrates; there is no document there to ask.
const inBrowser = () => typeof document !== 'undefined';

export function sharedFlag(
  read: () => boolean,
  subscribe: (changed: () => void) => () => void,
): () => Readonly<ShallowRef<boolean>> {
  const value = shallowRef(inBrowser() && read());
  let readers = 0;
  let unsubscribe: (() => void) | null = null;

  return () => {
    readers += 1;
    if (readers === 1 && inBrowser()) {
      // The value can have moved while nothing was subscribed, including before the first island hydrated.
      value.value = read();
      // Every island on the page shares one instance of this module, so this subscribes once, not once per island.
      unsubscribe = subscribe(() => {
        value.value = read();
      });
    }

    onScopeDispose(() => {
      readers -= 1;
      if (readers === 0) {
        unsubscribe?.();
        unsubscribe = null;
      }
    });

    return value;
  };
}
