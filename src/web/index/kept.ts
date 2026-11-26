export type Remembering = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

// A browser that blocks storage, or Safari in a private window, throws on reaching it.
const attempt = <T>(reach: () => T, otherwise: T): T => {
  try {
    return reach();
  } catch {
    return otherwise;
  }
};

export const kept = (key: string, storage: () => Remembering) => ({
  get: () => attempt(() => storage().getItem(key) ?? undefined, undefined),
  set: (value: string) => attempt(() => storage().setItem(key, value), undefined),
  remove: () => attempt(() => storage().removeItem(key), undefined),
});
