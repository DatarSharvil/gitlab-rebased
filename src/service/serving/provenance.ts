import type { PublishedData } from '~/cli/published_data';
import type { Provenance, StoredReport, TokenOwner } from './store';
import { subjectIdOf } from './viewing';

/** What the writer can vouch for about a run, which no report it is handed carries. */
export interface Vouched {
  /** The instance the writer knows the run read, rather than the one a payload claims. */
  readonly instanceUrl: string;
  readonly account: number;
  readonly year: string;
  /** When the report was gathered, as the writer is in a position to say. */
  readonly at: Date;
}

/** A run the subject's own token did not drive saw their public work alone, which is what `privateWork` records. */
export const tokenOwnerOf = (report: PublishedData): TokenOwner =>
  report.run_capabilities.privateWork ? 'subject' : 'other';

export const provenanceOf = (report: PublishedData, vouched: Vouched): Provenance => ({
  instanceUrl: vouched.instanceUrl,
  gatheredAt: vouched.at.toISOString(),
  tokenOwner: tokenOwnerOf(report),
});

/** The row a report is stored as: its name comes off the report, the rest off whoever wrote it. */
export const storedReport = (report: PublishedData, vouched: Vouched): StoredReport => ({
  subjectId: subjectIdOf(vouched.account),
  username: report.user_info.username,
  year: vouched.year,
  provenance: provenanceOf(report, vouched),
  report,
});

/** The same row, where the provenance was recorded beside the files rather than derived from them. */
export const storedReportWith = (report: PublishedData, year: string, provenance: Provenance): StoredReport => ({
  subjectId: report.user_info.id,
  username: report.user_info.username,
  year,
  provenance,
  report,
});
