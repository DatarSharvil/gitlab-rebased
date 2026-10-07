import { fromReport, readPublishedData } from '~/cli/published_data';
import { type PublicReport, publicReport } from './publicReport';
import type { Provenance, ReportStore } from './store';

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
}

export const reportFor = async (asked: Asked, store: ReportStore): Promise<Served | undefined> => {
  const stored = await store.find(asked.subject, asked.year);
  if (stored === undefined) return undefined;
  const at = `a stored report of ${stored.year}`;

  return {
    report: publicReport(await readPublishedData(fromReport(stored.report, at)), at),
    year: stored.year,
    provenance: stored.provenance,
  };
};
