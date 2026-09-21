import type { Ref } from 'vue';
import { ref } from 'vue';
import { type BucketPair, itemised, population, withheld } from '../../projections/population';

export interface Showing {
  /** What the include-private control is bound to. */
  readonly includePrivate: Ref<boolean>;
  /** Whether the control may be offered: only where flipping it would move a figure on screen. */
  readonly offered: (...families: (BucketPair<unknown, unknown> | undefined)[]) => boolean;
  readonly of: <Public, Private>(family: BucketPair<Public, Private> | undefined) => (Public | Private)[];
}

export function useShowing(): Showing {
  const includePrivate = ref(false);

  return {
    includePrivate,
    offered: (...families) => families.some((family) => withheld(family) > 0),
    of: (family) => (includePrivate.value ? population(family) : itemised(family)),
  };
}
