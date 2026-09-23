import { usernameKey } from '~/shared/usernames';
import type { GatherRun, ReportAddress, StoredReport } from './store';

/** Postgres orders a text column by collation, and a fixed-width ISO-8601 instant sorts alike under every one. */
export const anInstant = (at: string, ordering: string): string => {
  const read = new Date(at);

  if (Number.isNaN(read.getTime())) {
    throw new Error(`"${at}" is not a timestamp, and the store orders ${ordering} by one`);
  }
  return read.toISOString();
};

/** Which row a report is: a username can be released and re-registered, a subject id cannot. */
export const heldAt = ({ subjectId, year }: ReportAddress): string => `${subjectId}\u0000${year}`;

/** Which address it answers at, folded the way a URL may spell it. */
export const askedAt = (subject: string, year: string): string => `${usernameKey(subject)}\u0000${year}`;

export const addressedAt = ({ username, year }: ReportAddress): string => askedAt(username, year);

/** Newest gathered first, which is what a released username resolves to. */
export const byGatheredAt = (one: StoredReport, other: StoredReport): number =>
  other.provenance.gatheredAt.localeCompare(one.provenance.gatheredAt);

/** The order every report is listed in, which is the order their addresses read. */
export const byAddress = (one: ReportAddress, other: ReportAddress): number =>
  addressedAt(one).localeCompare(addressedAt(other));

/** Newest first: a page offering one report offers the year a reader most likely came for. */
export const byYearDescending = (one: string, other: string): number => other.localeCompare(one);

/** Most recently started first. */
export const byStartedAt = (one: GatherRun, other: GatherRun): number => other.startedAt.localeCompare(one.startedAt);

export const aReference = (): string => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
