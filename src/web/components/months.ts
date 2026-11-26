export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const MONTH_ABBREVIATIONS = MONTHS.map((month) => month.slice(0, 3));

export const formatDay = (instant: string): string =>
  new Date(instant).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export interface Peak {
  month: number;
  merged: number;
  pace: number | null;
}

export const peakOf = (monthlyMerges: readonly number[]): Peak | null => {
  const merged = Math.max(0, ...monthlyMerges);
  if (merged <= 0) return null;
  const month = monthlyMerges.indexOf(merged);
  const others = monthlyMerges.filter((_, index) => index !== month);
  const usual = others.reduce((sum, count) => sum + count, 0) / Math.max(1, others.length);
  return { month, merged, pace: usual > 0 ? Math.round((merged / usual) * 10) / 10 : null };
};
