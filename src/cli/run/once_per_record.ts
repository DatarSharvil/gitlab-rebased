export interface LookedUp<T> {
  readonly found: T | undefined;
  readonly knownAs: readonly string[];
}

export const oncePerRecord = <T>() => {
  const held = new Map<string, Promise<T | undefined>>();

  return {
    has: (key: string): boolean => held.has(key),

    lookUp: (key: string, fetch: () => Promise<LookedUp<T>>): Promise<T | undefined> => {
      const already = held.get(key);
      if (already) {
        return already;
      }

      const pending: Promise<T | undefined> = fetch().then(
        ({ found, knownAs }) => {
          for (const alias of knownAs) {
            if (!held.has(alias)) held.set(alias, pending);
          }
          return found;
        },
        (error: unknown) => {
          for (const [alias, lookup] of held) {
            if (lookup === pending) held.delete(alias);
          }
          throw error;
        },
      );
      held.set(key, pending);
      return pending;
    },
  };
};
