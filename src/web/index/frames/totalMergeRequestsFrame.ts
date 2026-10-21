import type { StoryFigures } from '../storyFigures';
import { formatFigure } from './frameProgress';

type TotalMergeRequestsFigures = Pick<StoryFigures, 'totalAuthoredMRs' | 'totalReviewedMRs' | 'uniqueProjects'>;

const noun = (count: number, singular: string, plural = `${singular}s`) => (count === 1 ? singular : plural);

export const totalMergeRequestsCopy = ({
  totalAuthoredMRs,
  totalReviewedMRs,
  uniqueProjects,
}: TotalMergeRequestsFigures) => ({
  unit: noun(totalAuthoredMRs, 'merge request'),
  visualisationLabel: `A grid lit in proportion to ${formatFigure(totalAuthoredMRs)} ${noun(totalAuthoredMRs, 'merge request')} shipped`,
  details: [
    { figure: formatFigure(totalReviewedMRs), label: noun(totalReviewedMRs, 'review given', 'reviews given') },
    { figure: formatFigure(uniqueProjects), label: noun(uniqueProjects, 'project') },
  ],
});
