import { type PublicReport, refusingPrivateWork } from './publicReport';
import type { Provenance, SavedGraph, SavedSet, StoredReport } from './store';
import { subjectIdOf } from './viewing';

export interface Vouched {
  readonly instanceUrl: string;
  readonly account: number;
  readonly year: string;
  readonly at: Date;
}

export const savedSet = (
  of: Pick<SavedSet, 'username' | 'year'>,
  set: string,
  records: unknown,
  until: number,
): SavedSet => ({ ...of, set, records: refusingPrivateWork({ [set]: records }, 'a record set')[set], until });

export const storedReport = (report: Omit<PublicReport, 'network_graph'>, vouched: Vouched): StoredReport => ({
  subjectId: subjectIdOf(vouched.account),
  username: report.user_info.username,
  year: vouched.year,
  provenance: { instanceUrl: vouched.instanceUrl, gatheredAt: vouched.at.toISOString() },
  report,
});

export const storedReportWith = (report: PublicReport, year: string, provenance: Provenance): StoredReport => ({
  subjectId: report.user_info.id,
  username: report.user_info.username,
  year,
  provenance,
  report,
});

export const storedGraph = (
  account: number,
  year: string,
  reportGatheredAt: string,
  at: Date,
  graph: PublicReport['network_graph'],
): SavedGraph => ({
  subjectId: subjectIdOf(account),
  year,
  reportGatheredAt,
  gatheredAt: at.toISOString(),
  graph,
});
