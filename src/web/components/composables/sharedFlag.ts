import type { ShallowRef } from 'vue';
import { onScopeDispose, shallowRef } from 'vue';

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
