import type { Served } from '../serving/reports';

/** A finished year cannot change, so the page of it never needs building again. */
const FOREVER_IN_SECONDS = 31_536_000;

/** The year still being gathered changes under the address, as each run of it lands. */
const A_WHILE_IN_SECONDS = 3_600;

export const cachingFor = (served: Pick<Served, 'year' | 'theirOwn'> | undefined, now: Date = new Date()): string => {
  if (served?.theirOwn) return 'private, no-store';

  const finished = served !== undefined && Number(served.year) < now.getUTCFullYear();

  return `public, max-age=0, s-maxage=${finished ? FOREVER_IN_SECONDS : A_WHILE_IN_SECONDS}`;
};
