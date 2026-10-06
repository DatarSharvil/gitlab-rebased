import { fromReport, readPublishedData } from '~/cli/published_data';
import { type PublicReport, publicReport } from './publicReport';
import type { Provenance, ReportStore } from './store';

export interface Asked {
  readonly subject: string;
  readonly year: string;
}

const FOREVER_IN_SECONDS = 31_536_000;

const A_WHILE_IN_SECONDS = 3_600;

const keptFor = (seconds: number): string => `public, max-age=0, s-maxage=${seconds}`;

export const CACHING_FOR_NO_REPORT = keptFor(A_WHILE_IN_SECONDS);

export interface Served {
  readonly report: PublicReport;
  readonly year: string;
  readonly provenance: Provenance;
  readonly caching: string;
}

export const reportFor = async (asked: Asked, store: ReportStore, now: Date): Promise<Served | undefined> => {
  const stored = await store.find(asked.subject, asked.year);
  if (stored === undefined) return undefined;
  const at = `a stored report of ${stored.year}`;

  return {
    report: publicReport(await readPublishedData(fromReport(stored.report, at)), at),
    year: stored.year,
    provenance: stored.provenance,
    caching: keptFor(Number(stored.year) < now.getUTCFullYear() ? FOREVER_IN_SECONDS : A_WHILE_IN_SECONDS),
  };
};
