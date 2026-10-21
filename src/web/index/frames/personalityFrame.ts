import type { PersonalityFigures } from '../codePersonality';
import { formatFigure } from './frameFigure';

const mergeRequests = (count: number) => `${formatFigure(count)} ${count === 1 ? 'merge request' : 'merge requests'}`;

export const personalityVisualisation = ({ totalAuthoredMRs, totalReviewedMRs }: PersonalityFigures) => {
  const value = totalAuthoredMRs + totalReviewedMRs;
  return {
    value,
    visualisationLabel: `A grid lit in proportion to ${mergeRequests(value)} authored or reviewed`,
    caption: `${mergeRequests(totalAuthoredMRs)} authored, ${formatFigure(totalReviewedMRs)} reviewed`,
  };
};
