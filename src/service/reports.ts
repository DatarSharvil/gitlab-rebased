import { narrowed } from '~/cli/narrowing';
import { fromReport, type PublishedData, readPublishedData } from '~/cli/published_data';
import { openStore, type Provenance, type ReportStore } from './store';

/** Which report a URL asks for: `/<subject>/<year>`, as the path spells them. */
export interface Asked {
  readonly subject: string;
  readonly year: string;
}

/** What a route is served: a report it may publish whole, and what the run that wrote it recorded. */
export interface Served {
  readonly report: PublishedData;
  readonly provenance: Provenance;
}

let opened: ReportStore | undefined;

/** One connection for the process: the store is opened on the first request and kept open. */
const onDisk = (): ReportStore => (opened ??= openStore());

/**
 * Narrowed here rather than by the route: what a route cannot get hold of, no page can publish.
 * Parsed here too, because the store keeps what it was handed — an older CLI wrote some of it, and
 * the schemas the site is built from are what say whether a page can be rendered from it at all.
 */
export const reportFor = async (asked: Asked, store: ReportStore = onDisk()): Promise<Served | undefined> => {
  const stored = store.find(asked.subject, asked.year);
  if (stored === undefined) return undefined;

  const at = `the stored report for @${stored.username} ${stored.year}`;
  const report = await readPublishedData(fromReport(stored.report, at));

  return { report: narrowed(report), provenance: stored.provenance };
};

/**
 * Which years a subject has a report here. Not a report and not private: it says no more than the
 * pages themselves do, each of which answers at an address anyone can ask for.
 */
export const yearsFor = (subject: string, store: ReportStore = onDisk()): string[] => store.yearsFor(subject);
