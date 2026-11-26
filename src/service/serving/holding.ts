import type { ReportAddress } from './store';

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

export const seasonOf = (at: number): number => {
  const day = new Date(at);

  return day.getUTCFullYear() - (day.getUTCMonth() === 0 ? 1 : 0);
};

export const aReference = (): string => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');

export const BOARD_PAGE = 20;

export const boardPagesOf = (found: number): number => Math.max(1, Math.ceil(found / BOARD_PAGE));
