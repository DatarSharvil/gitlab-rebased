import type { PublishedData } from '~/cli/published_data';
import type { Provenance, SavedSet, StoredReport } from './store';
import { subjectIdOf } from './viewing';

export interface Vouched {
  readonly instanceUrl: string;
  readonly account: number;
  readonly year: string;
  readonly at: Date;
}

const A_PRIVATE_FIELD = /^private[A-Z]/;

const carried = (held: unknown): boolean => held === true || (Array.isArray(held) && held.length > 0);

const privateIn = (value: unknown, at: string): string[] => {
  if (Array.isArray(value)) {
    return [...new Set(value.flatMap((one) => (one?.isPrivate === true ? [at] : privateIn(one, at))))];
  }
  if (value === null || typeof value !== 'object') return [];

  return Object.entries(value).flatMap(([key, held]) => {
    const path = at === '' ? key : `${at}.${key}`;

    return A_PRIVATE_FIELD.test(key) ? (carried(held) ? [path] : []) : privateIn(held, path);
  });
};

export const privateWorkIn = (report: PublishedData): string[] => privateIn(report, '');

const refusingPrivateWork = <Held>(held: Held): Held => {
  const found = privateIn(held, '');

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

export const storedReport = (report: PublishedData, vouched: Vouched): StoredReport => ({
  subjectId: subjectIdOf(vouched.account),
  username: report.user_info.username,
  year: vouched.year,
  provenance: { instanceUrl: vouched.instanceUrl, gatheredAt: vouched.at.toISOString() },
  report: refusingPrivateWork(report),
});

export const storedReportWith = (report: PublishedData, year: string, provenance: Provenance): StoredReport => ({
  subjectId: report.user_info.id,
  username: report.user_info.username,
  year,
  provenance,
  report: refusingPrivateWork(report),
});
