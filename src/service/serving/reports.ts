import { fromReport, readPublishedData } from '~/cli/published_data';
import { NO_GRAPH, THE_GRAPH } from '~/cli/published_files';
import { PAGE_DATA, type PageData, type PagePath } from '~/web/projections/pageData';
import { requestsForAGraph } from './estimating';
import { type PublicReport, publicReport } from './publicReport';
import type { Pages, Provenance, ReportStore, StoredPage, StoredReport } from './store';

export interface Asked {
  readonly subject: string;
  readonly year: string;
  readonly page: PagePath;
}

const AN_HOUR_IN_SECONDS = 3_600;

export const CACHING = `public, max-age=0, s-maxage=${AN_HOUR_IN_SECONDS}`;

export const PAGES_VERSION = 'Cb0y3sdP31_0nWTl';

interface Read {
  readonly report: PublicReport;
  readonly graphed: boolean;
}

export const readReport = async (stored: StoredReport, at = `a stored report of ${stored.year}`): Promise<Read> => {
  const held = Object(stored.report) as object;
  const graphed = stored.graph !== undefined || THE_GRAPH in held;
  const report = { [THE_GRAPH]: NO_GRAPH, ...held, ...(stored.graph && { [THE_GRAPH]: stored.graph.graph }) };

  return { report: publicReport(await readPublishedData(fromReport(report, at)), at), graphed };
};

interface Page {
  readonly data: PageData;
  readonly requestsForAGraph?: number;
}

export const pagesOf = async (stored: StoredReport, at?: string): Promise<Pages> => {
  const { report, graphed } = await readReport(stored, at);
  const byPage: Record<string, Page> = Object.fromEntries(
    Object.entries(PAGE_DATA).map(([path, compute]) => [path, { data: compute(report) }]),
  );

  if (!graphed) byPage.impact = { ...byPage.impact, requestsForAGraph: requestsForAGraph(report) };
  return { version: PAGES_VERSION, byPage };
};

export const save = async (into: ReportStore, row: StoredReport): Promise<void> =>
  into.write(row, await pagesOf(row, `a report of ${row.year} to store`));

export interface Served extends Page {
  readonly year: string;
  readonly provenance: Provenance;
  readonly graphAt?: string;
}

type Where = Pick<Served, 'year' | 'provenance' | 'graphAt'>;

interface Again {
  readonly where: Where;
  readonly pages: Pages;
}

const computing = new Map<string, Promise<Again | undefined>>();

const computedAgain = async (found: StoredPage, store: ReportStore): Promise<Again | undefined> => {
  const stored = await store.find(found.username, found.year);

  if (stored === undefined) return undefined;
  const { subjectId, year, provenance } = stored;
  const graphAt = stored.graph?.gatheredAt;
  const pages = await pagesOf(stored);

  await store.savePages({ subjectId, year, gatheredAt: provenance.gatheredAt, graphAt }, pages);
  return { where: { year, provenance, graphAt }, pages };
};

const onceComputedAgain = (found: StoredPage, store: ReportStore): Promise<Again | undefined> => {
  const key = JSON.stringify([found.subjectId, found.year, found.provenance.gatheredAt, found.graphAt]);
  const going = computing.get(key) ?? computedAgain(found, store).finally(() => computing.delete(key));

  computing.set(key, going);
  return going;
};

const servedAs = ({ year, provenance, graphAt }: Where, computed: unknown): Served => ({
  year,
  provenance,
  graphAt,
  ...(computed as Page),
});

export const pageFor = async (asked: Asked, store: ReportStore): Promise<Served | undefined> => {
  const found = await store.pageOf(asked.subject, asked.year, asked.page);

  if (found === undefined) return undefined;
  if (found.page?.version === PAGES_VERSION) return servedAs(found, found.page.computed);
  const again = await onceComputedAgain(found, store);

  return again && servedAs(again.where, again.pages.byPage[asked.page]);
};
