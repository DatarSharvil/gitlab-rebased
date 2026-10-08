import { fromReport, readPublishedData } from '~/cli/published_data';
import { NO_GRAPH, THE_GRAPH } from '~/cli/published_files';
import { type PublicReport, publicReport } from './publicReport';
import type { Provenance, ReportStore, StoredReport } from './store';

export interface Asked {
  readonly subject: string;
  readonly year: string;
}

const AN_HOUR_IN_SECONDS = 3_600;

export const CACHING = `public, max-age=0, s-maxage=${AN_HOUR_IN_SECONDS}`;

export interface Served {
  readonly report: PublicReport;
  readonly year: string;
  readonly provenance: Provenance;
  readonly graphed: boolean;
  readonly graphAt?: string;
}

export const servedFrom = async (stored: StoredReport): Promise<Served> => {
  const at = `a stored report of ${stored.year}`;
  const held = Object(stored.report) as object;
  const graphed = stored.graph !== undefined || THE_GRAPH in held;
  const report = { [THE_GRAPH]: NO_GRAPH, ...held, ...(stored.graph && { [THE_GRAPH]: stored.graph.graph }) };

  return {
    report: publicReport(await readPublishedData(fromReport(report, at)), at),
    year: stored.year,
    provenance: stored.provenance,
    graphed,
    graphAt: stored.graph?.gatheredAt,
  };
};

export const reportFor = async (asked: Asked, store: ReportStore): Promise<Served | undefined> => {
  const stored = await store.find(asked.subject, asked.year);

  return stored && servedFrom(stored);
};
