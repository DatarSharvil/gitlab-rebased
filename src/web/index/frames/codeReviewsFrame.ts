import type { FrameBlocks } from '../blockLayer';
import type { StoryFigures } from '../storyFigures';
import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

type CodeReviewsFigures = Pick<StoryFigures, 'totalReviewedMRs' | 'totalComments'>;

interface CodeReviewsFrameCopy {
  noun: string;
  comments: string;
  cheer: string;
}

export const codeReviewsFrameCopy = ({
  totalReviewedMRs,
  totalComments,
}: CodeReviewsFigures): CodeReviewsFrameCopy => ({
  noun: plural(totalReviewedMRs, 'merge request'),
  comments: `${formatFigure(totalComments)} ${plural(totalComments, 'comment')} left`,
  cheer: totalReviewedMRs > 0 ? 'Helping teammates ship better code!\u00a0💪' : '',
});

export const codeReviewsBlocks = ({ totalReviewedMRs }: Pick<StoryFigures, 'totalReviewedMRs'>): FrameBlocks => ({
  value: totalReviewedMRs,
  label: gridLabel(`${formatFigure(totalReviewedMRs)} ${plural(totalReviewedMRs, 'merge request')} reviewed`),
});
