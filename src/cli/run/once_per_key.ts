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
