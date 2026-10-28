import type { StoryFigures } from '../storyFigures';
import { type FrameCopyText, plural } from './frameCopy';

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

export const climbCopy = ({ monthlyMerges }: Pick<StoryFigures, 'monthlyMerges'>): FrameCopyText => {
  const peak = peakOf(monthlyMerges);
  if (!peak) {
    return {
      headline: ['Your climb is still ', { figure: 'ahead', key: true }, '.'],
      body: [['Your busiest month will rise here.']],
    };
  }
  const changes = `${plural(peak.merged, 'change')}`;
  return {
    headline: ['Then came ', { figure: MONTHS[peak.month], key: true }, ', your big climb.'],
    body: [
      peak.pace !== null && peak.pace > 1
        ? [{ figure: peak.merged }, ` ${changes}, `, { figure: `${peak.pace}×` }, ' your usual pace.']
        : [{ figure: peak.merged }, ` ${changes}, your busiest month.`],
    ],
  };
};
