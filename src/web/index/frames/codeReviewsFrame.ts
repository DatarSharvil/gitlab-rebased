import type { StoryFigures } from '../storyFigures';
import { formatFigure } from './frameProgress';

type CodeReviewsFigures = Pick<StoryFigures, 'totalReviewedMRs' | 'totalComments'>;

interface CodeReviewsFrameCopy {
  noun: string;
  comments: string;
  cheer: string;
  visualisationLabel: string;
}

const mergeRequests = (count: number) => (count === 1 ? 'merge request' : 'merge requests');

const comments = (count: number) => (count === 1 ? 'comment' : 'comments');

export const codeReviewsFrameCopy = ({
  totalReviewedMRs,
  totalComments,
}: CodeReviewsFigures): CodeReviewsFrameCopy => ({
  noun: mergeRequests(totalReviewedMRs),
  comments: `${formatFigure(totalComments)} ${comments(totalComments)} left`,
  cheer: totalReviewedMRs > 0 ? 'Helping teammates ship better code!\u00a0💪' : '',
  visualisationLabel: `A grid lit in proportion to ${formatFigure(totalReviewedMRs)} ${mergeRequests(totalReviewedMRs)} reviewed`,
});
