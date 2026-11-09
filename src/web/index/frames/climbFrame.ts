import { MONTHS, peakOf } from '../peakMonth';
import { type FrameCopyText, plural } from '../phrases';
import type { StoryFigures } from '../storyFigures';

export const climbCopy = ({ monthlyMerges }: Pick<StoryFigures, 'monthlyMerges'>): FrameCopyText => {
  const peak = peakOf(monthlyMerges);
  if (!peak) {
    return {
      headline: ['Your climb is still ', { figure: 'ahead', key: true }, '.'],
      body: [['Your busiest month will rise here.']],
    };
  }
  const changes = plural(peak.merged, 'change');
  return {
    headline: ['Then came ', { figure: MONTHS[peak.month], key: true }, ', your big climb.'],
    body: [
      peak.pace !== null && peak.pace > 1
        ? [{ figure: peak.merged }, ` ${changes}, `, { figure: `${peak.pace}×` }, ' your usual pace.']
        : [{ figure: peak.merged }, ` ${changes}, your busiest month.`],
    ],
  };
};
