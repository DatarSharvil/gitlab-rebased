/** The entry is dropped once the request settles, so a failed lookup is retried rather than remembered. */
export const singleFlight = <T>() => {
  const inFlight = new Map<string, Promise<T>>();

  return (key: string, fetch: () => Promise<T>): Promise<T> => {
    const existing = inFlight.get(key);
    if (existing) {
      return existing;
    }

    const pending = fetch().finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
    return pending;
  };
};
