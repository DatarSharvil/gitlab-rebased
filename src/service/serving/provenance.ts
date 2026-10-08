import { type PublicReport, privateWorkIn } from './publicReport';
import type { Provenance, SavedGraph, SavedSet, StoredReport } from './store';
import { subjectIdOf } from './viewing';

export interface Vouched {
  readonly instanceUrl: string;
  readonly account: number;
  readonly year: string;
  readonly at: Date;
}

const refusingPrivateWork = <Held>(held: Held): Held => {
  const found = privateWorkIn(held);

  if (found.length > 0) {
    throw new Error(`The store holds public work only, and this carries private work, in ${found.join(', ')}`);
  }
  return held;
};

export const savedSet = (
  of: Pick<SavedSet, 'username' | 'year'>,
  set: string,
  records: unknown,
  until: number,
): SavedSet => ({ ...of, set, records: refusingPrivateWork({ [set]: records })[set], until });

export const storedReport = (report: Omit<PublicReport, 'network_graph'>, vouched: Vouched): StoredReport => ({
  subjectId: subjectIdOf(vouched.account),
  username: report.user_info.username,
  year: vouched.year,
  provenance: { instanceUrl: vouched.instanceUrl, gatheredAt: vouched.at.toISOString() },
  report: refusingPrivateWork(report),
});

export const storedReportWith = (report: PublicReport, year: string, provenance: Provenance): StoredReport => ({
  subjectId: report.user_info.id,
  username: report.user_info.username,
  year,
  provenance,
  report: refusingPrivateWork(report),
});

export const storedGraph = (
  account: number,
  year: string,
  reportGatheredAt: string,
  at: Date,
  graph: unknown,
): SavedGraph => ({
  subjectId: subjectIdOf(account),
  year,
  reportGatheredAt,
  gatheredAt: at.toISOString(),
  graph: refusingPrivateWork({ network_graph: graph }).network_graph,
});
