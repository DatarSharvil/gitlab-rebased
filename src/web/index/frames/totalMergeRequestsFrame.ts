import type { FrameBlocks } from '../blockLayer';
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
  details: [
    { figure: formatFigure(totalReviewedMRs), label: plural(totalReviewedMRs, 'review given', 'reviews given') },
    { figure: formatFigure(uniqueProjects), label: plural(uniqueProjects, 'project') },
  ],
});

export const totalMergeRequestsBlocks = ({
  totalAuthoredMRs,
}: Pick<StoryFigures, 'totalAuthoredMRs'>): FrameBlocks => ({
  value: totalAuthoredMRs,
  label: gridLabel(`${formatFigure(totalAuthoredMRs)} ${plural(totalAuthoredMRs, 'merge request')} shipped`),
});
