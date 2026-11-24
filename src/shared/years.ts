/** `Date.UTC` maps 0-99 onto 1900-1999, so `25` and `0025` would report on 1925 rather than fail. */
const A_YEAR = /^[1-9]\d{3}$/;

export const isYear = (value: string): boolean => A_YEAR.test(value);

const opens = (year: number): number => Date.UTC(year, 0, 1, 0, 0, 0, 0);
const closes = (year: number): number => Date.UTC(year, 11, 31, 23, 59, 59, 999);

export const theYear = (year: number) => ({
  startDate: new Date(opens(year)).toISOString(),
  endDate: new Date(closes(year)).toISOString(),
});

export const withinTheYear = (instant: string, year: number): boolean => {
  const at = new Date(instant).getTime();

  return at >= opens(year) && at <= closes(year);
};

export const byTheEndOf = (instant: string, year: number): boolean => new Date(instant).getTime() <= closes(year);

export interface GatheredYear {
  readonly year: string;
  readonly gatheredAt: string;
}

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export const untilOf = ({ year, gatheredAt }: GatheredYear): string | undefined =>
  withinTheYear(gatheredAt, Number(year)) ? `until ${DAY.format(new Date(gatheredAt))}` : undefined;

export const yearUntil = (held: GatheredYear): string => [held.year, untilOf(held)].filter(Boolean).join(' · ');
