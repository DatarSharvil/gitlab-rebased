import { narrowed } from '~/cli/narrowing';
import { fromReport, type PublishedData, readPublishedData } from '~/cli/published_data';
import { type Provenance, type ReportStore, theStore } from './store';
import { theirOwnPage, type Viewing } from './viewing';

/** Which report a URL asks for: `/<subject>/<year>`, as the path spells them. */
export interface Asked {
  readonly subject: string;
  readonly year: string;
}

/** A finished year cannot change, so the page of it never needs building again. */
const FOREVER_IN_SECONDS = 31_536_000;

/** The year still being gathered changes under the address, as each run of it lands. */
const A_WHILE_IN_SECONDS = 3_600;

const keptFor = (seconds: number): string => `public, max-age=0, s-maxage=${seconds}`;

/** What may be kept of a reading no report was found for, which is what a year still going gets. */
export const CACHING_FOR_NO_REPORT = keptFor(A_WHILE_IN_SECONDS);

const cachingFor = (theirOwn: boolean, year: string, now: Date): string => {
  if (theirOwn) return 'private, no-store';

  return keptFor(Number(year) < now.getUTCFullYear() ? FOREVER_IN_SECONDS : A_WHILE_IN_SECONDS);
};

/** What a route is served: a report it may publish whole, what the run recorded, and what may be kept of it. */
export interface Served {
  readonly report: PublishedData;
  readonly year: string;
  readonly provenance: Provenance;
  readonly caching: string;
}

export const reportFor = async (
  asked: Asked,
  looking: Viewing | undefined,
  store: ReportStore = theStore(),
  now: Date = new Date(),
): Promise<Served | undefined> => {
  const stored = await store.find(asked.subject, asked.year);
  if (stored === undefined) return undefined;

  const at = `the stored report for @${stored.username} ${stored.year}`;
  const report = await readPublishedData(fromReport(stored.report, at));
  const theirOwn = theirOwnPage(looking, report.user_info, stored.provenance);

  return {
    report: theirOwn ? report : narrowed(report),
    year: stored.year,
    provenance: stored.provenance,
    caching: cachingFor(theirOwn, stored.year, now),
  };
};

export const yearsFor = (subject: string, store: ReportStore = theStore()): Promise<string[]> =>
  store.yearsFor(subject);
