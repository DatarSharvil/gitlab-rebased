import { usernameKey } from '~/shared/usernames';
import type { BoardScore, GatherRun, RankedRow, ReportAddress, StoredReport } from './store';

/** Postgres orders a text column by collation, and a fixed-width ISO-8601 instant sorts alike under every one. */
export const anInstant = (at: string, ordering: string): string => {
  const read = new Date(at);

  if (Number.isNaN(read.getTime())) {
    throw new Error(`"${at}" is not a timestamp, and the store orders ${ordering} by one`);
  }
  return read.toISOString();
};

export const heldAt = ({ subjectId, year }: Pick<ReportAddress, 'subjectId' | 'year'>): string =>
  `${subjectId}\u0000${year}`;

export const askedAt = (subject: string, year: string): string => `${usernameKey(subject)}\u0000${year}`;

export const addressedAt = ({ username, year }: ReportAddress): string => askedAt(username, year);

export const byGatheredAt = (one: StoredReport, other: StoredReport): number =>
  other.provenance.gatheredAt.localeCompare(one.provenance.gatheredAt);

export const byAddress = (one: ReportAddress, other: ReportAddress): number =>
  addressedAt(one).localeCompare(addressedAt(other));

export const byYearDescending = (one: string, other: string): number => other.localeCompare(one);

export const byStartedAt = (one: GatherRun, other: GatherRun): number => other.startedAt.localeCompare(one.startedAt);

export const seasonOf = (at: number): number => {
  const day = new Date(at);

  return day.getUTCFullYear() - (day.getUTCMonth() === 0 ? 1 : 0);
};

export const aReference = (): string => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');

export const BOARD_PAGE = 20;

export const boardPagesOf = (found: number): number => Math.max(1, Math.ceil(found / BOARD_PAGE));

const byCodeUnits = (one: string, other: string): number => (one < other ? -1 : one > other ? 1 : 0);

export const byRank = (one: BoardScore, other: BoardScore): number =>
  other.score - one.score || one.reachedAt - other.reachedAt || byCodeUnits(one.subjectId, other.subjectId);

export const rankedOn = (board: readonly BoardScore[]): RankedRow[] => {
  const ordered = [...board].sort(byRank);

  return ordered.map(({ reachedAt: _, ...row }) => ({
    ...row,
    rank: ordered.findIndex(({ score }) => score === row.score) + 1,
  }));
};
