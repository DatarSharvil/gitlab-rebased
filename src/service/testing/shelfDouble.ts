import { type Kept, type Shelf, shelf } from '../gather/shelf';

/**
 * An object store of one map. The values are cloned on the way in, as a real one clones them, so a
 * caller holding on to what it put down cannot change what a reload would have found.
 */
export const inMemory = (): Kept => {
  const held = new Map<string, unknown>();

  return {
    put: (key, value) => {
      held.set(key, structuredClone(value));
      return Promise.resolve();
    },
    taken: (key) => Promise.resolve(held.get(key)),
  };
};

export const aShelf = (): Shelf => shelf(inMemory());
