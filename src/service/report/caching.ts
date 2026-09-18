import type { Served } from '../serving/reports';

/** A finished year cannot change, so the page of it never needs building again. */
const FOREVER_IN_SECONDS = 31_536_000;

/** The year still being gathered changes under the address, as each run of it lands. */
const A_WHILE_IN_SECONDS = 3_600;

/**
 * A licence to keep a finished year rather than a claim that one is right: #202 means some stored
 * finished-year reports are wrong. So the shared cache keeps it and the reader revalidates — that
 * cache being the one an operator can purge, and a reader's being the one nobody can.
 *
 * A miss is not kept as a finished year whatever year it is of, an address a report has not been
 * published to being one that will start answering.
 */
export const cachingFor = (served: Pick<Served, 'year' | 'theirOwn'> | undefined, now: Date = new Date()): string => {
  if (served?.theirOwn) return 'private, no-store';

  const finished = served !== undefined && Number(served.year) < now.getUTCFullYear();

  return `public, max-age=0, s-maxage=${finished ? FOREVER_IN_SECONDS : A_WHILE_IN_SECONDS}`;
};
