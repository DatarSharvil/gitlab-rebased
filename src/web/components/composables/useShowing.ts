import type { Ref } from 'vue';
import { ref } from 'vue';
import { type BucketPair, itemised, population, withheld } from '../../projections/population';

export interface Showing {
  readonly includePrivate: Ref<boolean>;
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
