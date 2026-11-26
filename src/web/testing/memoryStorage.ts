import type { Remembering } from '../index/kept';

export const memoryStorage = (held: Map<string, string> = new Map()): Remembering => ({
  getItem: (key) => held.get(key) ?? null,
  setItem: (key, value) => void held.set(key, value),
  removeItem: (key) => void held.delete(key),
});
