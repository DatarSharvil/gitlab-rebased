import type { ShallowRef } from 'vue';
import { onScopeDispose, shallowRef } from 'vue';

// Astro renders a page on the server before any island hydrates, and there is no browser there to
// ask. Neither `read` nor `subscribe` runs until there is one, and the flag answers false so far.
const inBrowser = () => typeof document !== 'undefined';

/**
 * One page-wide boolean, read by as many components as ask for it.
 *
 * Every island on a page shares one instance of this module, so the subscription made here is made
 * once — where a `MutationObserver` or `resize` handler written into a component is made once per
 * island. It starts with the first reader and ends with the last, which is what keeps a listener
 * from outliving the components that wanted it.
 *
 * `read` runs again when the first reader arrives, because the value can have moved while nothing
 * was subscribed — including between this module loading and the page's first island hydrating.
 */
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
      value.value = read();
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
