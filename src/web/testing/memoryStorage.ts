export const memoryStorage = (held: Map<string, string> = new Map()): Pick<Storage, 'getItem' | 'setItem'> => ({
  getItem: (key) => held.get(key) ?? null,
  setItem: (key, value) => void held.set(key, value),
});
