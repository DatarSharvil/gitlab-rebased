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
  /**
   * The year it is of, as the store holds it rather than as the path spelled it. Every island
   * filters its records by the year it is handed, so this is what the page is of and not a label
   * on it: rendered under any other year, the page is complete, well-formed and empty.
   */
  readonly year: string;
  readonly provenance: Provenance;
  /**
   * Whether this is the subject's own reading of it, and so whether the private aggregates are in
   * the report above. A route has no say in it; it is told, because what it holds is already
   * decided and a response cached for everyone would undo that.
   */
  readonly theirOwn: boolean;
}

/**
 * Narrowed here rather than by the route: what a route cannot get hold of, no page can publish, and
 * the two views are two projections of one report rather than two readings of a page. Parsed here
 * too, because the store keeps what it was handed — an older CLI wrote some of it, and the schemas
 * the site is built from are what say whether a page can be rendered from it at all.
 */
export const reportFor = async (
  asked: Asked,
  looking: Viewing | undefined,
  store: ReportStore = theStore(),
): Promise<Served | undefined> => {
  const stored = store.find(asked.subject, asked.year);
  if (stored === undefined) return undefined;

  const at = `the stored report for @${stored.username} ${stored.year}`;
  const report = await readPublishedData(fromReport(stored.report, at));
  // The report's own claim about whose it is rather than the row's, because the report is what is
  // about to be rendered.
  const theirOwn = theirOwnPage(looking, report.user_info, stored.provenance);

  return {
    report: theirOwn ? report : narrowed(report),
    year: stored.year,
    provenance: stored.provenance,
    theirOwn,
  };
};

/**
 * Which years a subject has a report here. Not a report and not private: it says no more than the
 * pages themselves do, each of which answers at an address anyone can ask for.
 */
export const yearsFor = (subject: string, store: ReportStore = theStore()): string[] => store.yearsFor(subject);
