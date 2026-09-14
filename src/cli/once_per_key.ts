/**
 * Answers every lookup of one key with the first lookup's, for as long as the run lasts.
 *
 * What is held is the promise rather than what it resolves to, so a caller arriving while the
 * first request is still out waits on that request instead of issuing its own — and the entry is
 * never dropped, so one arriving long after waits on nothing at all.
 *
 * Which is the whole of the difference from `singleFlight`, and the only thing to decide between
 * them on: this remembers a failure as well as a success. A processor that cannot fetch one of its
 * records fails the run it is part of, so the second caller's fate was settled by the first.
 */
export const oncePerKey = <T>() => {
  const answered = new Map<string, Promise<T>>();

  return (key: string, fetch: () => Promise<T>): Promise<T> => {
    const held = answered.get(key);
    if (held) {
      return held;
    }

    const pending = fetch();
    answered.set(key, pending);
    return pending;
  };
};
