import { narrowed } from '~/cli/narrowing';
import { fromReport, type PublishedData, readPublishedData } from '~/cli/published_data';
import { type Provenance, type ReportStore, theStore } from './store';
import { theirOwnPage, type Viewing } from './viewing';

/** Which report a URL asks for: `/<subject>/<year>`, as the path spells them. */
export interface Asked {
  readonly subject: string;
  readonly year: string;
}

/** What a route is served: a report it may publish whole, and what the run that wrote it recorded. */
export interface Served {
  readonly report: PublishedData;
  readonly year: string;
  readonly provenance: Provenance;
  readonly theirOwn: boolean;
}

export const reportFor = async (
  asked: Asked,
  looking: Viewing | undefined,
  store: ReportStore = theStore(),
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
    theirOwn,
  };
};

export const yearsFor = (subject: string, store: ReportStore = theStore()): Promise<string[]> =>
  store.yearsFor(subject);
