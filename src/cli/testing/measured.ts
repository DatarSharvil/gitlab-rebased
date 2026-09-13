/**
 * A figure read off a real account, and the draws that put it back.
 *
 * Every volume the synthetic world is built at is a measurement, and a measurement of a real
 * account is never a range: a merge request carries one note or ninety-nine, and the mean of five
 * describes neither. So a figure is stated as the quantiles it was measured at and drawn back by
 * interpolating between them, which reproduces the median exactly and the mean to within a tenth.
 */

/** Where each of a `Measured`'s nine figures was read: the ends, the quartiles and the tail. */
const QUANTILES = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99, 1] as const;

export type Measured = readonly [number, number, number, number, number, number, number, number, number];

/** A draw off a measured figure, at the precision it is wanted to: counts whole, ratios not. */
export const drawnFrom = (measured: Measured, draw: number, places = 0): number => {
  const upper = QUANTILES.findIndex((quantile) => draw < quantile);
  if (upper <= 0) {
    return measured[measured.length - 1];
  }

  const within = (draw - QUANTILES[upper - 1]) / (QUANTILES[upper] - QUANTILES[upper - 1]);
  const at = measured[upper - 1] + within * (measured[upper] - measured[upper - 1]);
  return Math.round(at * 10 ** places) / 10 ** places;
};

/**
 * Where the draws come from. `Math.random` takes no seed and faker's belongs to a dependency, and
 * a golden master that moves when either of them does is not one — so the sequence is four lines
 * here instead. Bit-mixing over a counter, which is all a world nothing hides in asks for.
 */
export const sequence = (seed: number): (() => number) => {
  let state = seed;

  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};

export const pick = <T>(from: readonly T[], draw: number): T =>
  from[Math.min(from.length - 1, Math.floor(draw * from.length))];

/** One of a measured mix, in the proportion it was measured at. */
export const weighted = <T>(from: readonly (readonly [T, number])[], draw: number): T => {
  let remaining = draw * from.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of from) {
    remaining -= weight;
    if (remaining <= 0) {
      return value;
    }
  }
  return from[from.length - 1][0];
};

/**
 * A total split in measured shares, for a world of any size: dealt out to whole records, with the
 * remainder settled on the first — the shares are given largest first — so the total is exact and
 * every share named gets at least one.
 */
export const dealt = (total: number, shares: readonly number[]): number[] => {
  if (total < shares.length) {
    return shares.map((_, index) => (index < total ? 1 : 0));
  }

  const weight = shares.reduce((sum, share) => sum + share, 0);
  const each = shares.map((share) => Math.max(1, Math.floor((share / weight) * total)));
  each[0] += total - each.reduce((sum, count) => sum + count, 0);
  return each;
};

/** Fisher-Yates, so what a record is drawn from does not follow from where it sits in a list. */
export const shuffled = <T>(items: readonly T[], draw: () => number): T[] => {
  const order = [...items];
  for (let index = order.length - 1; index > 0; index--) {
    const swap = Math.floor(draw() * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  return order;
};
