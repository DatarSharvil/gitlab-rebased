import type { PersonalityFigures } from '../codePersonality';
import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

const mergeRequests = (count: number) => `${formatFigure(count)} ${plural(count, 'merge request')}`;

export const personalityVisualisation = ({ totalAuthoredMRs, totalReviewedMRs }: PersonalityFigures) => {
  const value = totalAuthoredMRs + totalReviewedMRs;
  return {
    value,
    visualisationLabel: gridLabel(`${mergeRequests(value)} authored or reviewed`),
    caption: `${mergeRequests(totalAuthoredMRs)} authored, ${formatFigure(totalReviewedMRs)} reviewed`,
  };
};
