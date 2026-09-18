import { type Kept, type Shelf, shelf } from '../gather/shelf';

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
