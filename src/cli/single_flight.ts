/**
 * Collapses concurrent lookups of the same key onto one request.
 *
 * A cache that stores only resolved values cannot help callers that all miss before any of them
 * writes, which is every caller once scheduling moved into the client and the queues came out.
 * The entry is dropped once the request settles, so a value cache still answers later callers and
 * a failed lookup is retried rather than remembered.
 */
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
