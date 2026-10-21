import type { StoryFigures } from '../storyFigures';
import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

type TotalMergeRequestsFigures = Pick<StoryFigures, 'totalAuthoredMRs' | 'totalReviewedMRs' | 'uniqueProjects'>;

export const totalMergeRequestsCopy = ({
  totalAuthoredMRs,
  totalReviewedMRs,
  uniqueProjects,
}: TotalMergeRequestsFigures) => ({
  unit: plural(totalAuthoredMRs, 'merge request'),
  visualisationLabel: gridLabel(
    `${formatFigure(totalAuthoredMRs)} ${plural(totalAuthoredMRs, 'merge request')} shipped`,
  ),
  details: [
    { figure: formatFigure(totalReviewedMRs), label: plural(totalReviewedMRs, 'review given', 'reviews given') },
    { figure: formatFigure(uniqueProjects), label: plural(uniqueProjects, 'project') },
  ],
});
