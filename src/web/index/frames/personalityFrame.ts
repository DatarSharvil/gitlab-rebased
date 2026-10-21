import type { RunCapabilities } from '~/shared/capabilities';
import { codePersonality, type PersonalityFigures } from '../codePersonality';
import { gridLabel, plural, withheldGridLabel } from './frameCopy';
import { formatFigure } from './frameFigure';

type DiffStats = Pick<RunCapabilities, 'diffStats'>;

const mergeRequests = (count: number) => `${formatFigure(count)} ${plural(count, 'merge request')}`;

export const framePersonality = (figures: PersonalityFigures, { diffStats }: DiffStats) =>
  diffStats ? codePersonality(figures) : null;

export const personalityVisualisation = (
  { totalAuthoredMRs, totalReviewedMRs }: PersonalityFigures,
  { diffStats }: DiffStats,
) => {
  if (!diffStats) return { value: 0, visualisationLabel: withheldGridLabel('diffStats'), caption: '' };
  const value = totalAuthoredMRs + totalReviewedMRs;
  return {
    value,
    visualisationLabel: gridLabel(`${mergeRequests(value)} authored or reviewed`),
    caption: `${mergeRequests(totalAuthoredMRs)} authored, ${formatFigure(totalReviewedMRs)} reviewed`,
  };
};
