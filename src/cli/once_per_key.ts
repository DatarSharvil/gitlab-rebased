/** Unlike `singleFlight`, the entry is never dropped, so a failure is remembered as well as a success. */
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
