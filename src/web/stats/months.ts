export const monthNameOf = (timestamp: string): string =>
  new Date(timestamp).toLocaleString('default', { month: 'long' });

export const monthsInOrder = (timestamps: string[]): string[] => {
  // Keyed on the month number: the name is localised, so ordering or de-duplicating on it breaks off-locale.
  const named = new Map<number, string>();

  for (const timestamp of timestamps) {
    named.set(new Date(timestamp).getMonth(), monthNameOf(timestamp));
  }

  return [...named.entries()].sort(([a], [b]) => a - b).map(([, name]) => name);
};
