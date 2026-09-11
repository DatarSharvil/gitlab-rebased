/** What the two stats panels agree on about months, which is the name of one and the order of many. */

/** The month a timestamp falls in, named in whatever locale the reader is running. */
export const monthNameOf = (timestamp: string): string =>
  new Date(timestamp).toLocaleString('default', { month: 'long' });

/**
 * The months these timestamps fall in, each once, in calendar order.
 *
 * Ordered and de-duplicated on the month the timestamp carries rather than on the name it formats
 * to, because that name is localised: matched against a list of English months it is found nowhere
 * outside an English runtime, and both the order and the de-duplication quietly stop happening.
 */
export const monthsInOrder = (timestamps: string[]): string[] => {
  const named = new Map<number, string>();

  for (const timestamp of timestamps) {
    named.set(new Date(timestamp).getMonth(), monthNameOf(timestamp));
  }

  return [...named.entries()].sort(([a], [b]) => a - b).map(([, name]) => name);
};
