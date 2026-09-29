import type { PublishedData } from '~/cli/published_data';
import type { Provenance, StoredReport } from './store';
import { subjectIdOf } from './viewing';

export interface Vouched {
  readonly instanceUrl: string;
  readonly account: number;
  readonly year: string;
  readonly at: Date;
}

export const storedReport = (report: PublishedData, vouched: Vouched): StoredReport => ({
  subjectId: subjectIdOf(vouched.account),
  username: report.user_info.username,
  year: vouched.year,
  provenance: {
    instanceUrl: vouched.instanceUrl,
    gatheredAt: vouched.at.toISOString(),
    tokenOwner: report.run_capabilities.privateWork ? 'subject' : 'other',
  },
  report,
});

export const storedReportWith = (report: PublishedData, year: string, provenance: Provenance): StoredReport => ({
  subjectId: report.user_info.id,
  username: report.user_info.username,
  year,
  provenance,
  report,
});
