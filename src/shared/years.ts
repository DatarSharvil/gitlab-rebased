/** `Date.UTC` maps 0-99 onto 1900-1999, so `25` and `0025` would report on 1925 rather than fail. */
const A_YEAR = /^[1-9]\d{3}$/;

export const isYear = (value: string): boolean => A_YEAR.test(value);

/** The UTC year, end inclusive to the millisecond: a run's window, as the API's date arguments spell it. */
export interface YearWindow {
  readonly startDate: string;
  readonly endDate: string;
}

const opens = (year: number): number => Date.UTC(year, 0, 1, 0, 0, 0, 0);
const closes = (year: number): number => Date.UTC(year, 11, 31, 23, 59, 59, 999);

export const theYear = (year: number): YearWindow => ({
  startDate: new Date(opens(year)).toISOString(),
  endDate: new Date(closes(year)).toISOString(),
});

/** The same window, asked of a record a query could not be bounded on. An unreadable instant is in no year. */
export const withinTheYear = (instant: string, year: number): boolean => {
  const at = new Date(instant).getTime();

  return at >= opens(year) && at <= closes(year);
};
