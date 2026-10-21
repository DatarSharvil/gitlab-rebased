import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import CodeReviewsFrame from './CodeReviewsFrame.vue';
import { codeReviewsBlocks } from './codeReviewsFrame';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { contentFrameMeta } from './frameStorybook';

const reviews = ({ totalReviewedMRs, totalComments }: StoryFigures) => ({ totalReviewedMRs, totalComments });

const meta = {
  title: 'Frames/Code reviews',
  ...contentFrameMeta(codeReviewsBlocks),
  component: CodeReviewsFrame,
  args: { ...reviews(FIGURES.typical), progress: 1, flip: false },
} satisfies Meta<typeof CodeReviewsFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: reviews(FIGURES.zero) };

export const One: Story = { args: reviews(FIGURES.one) };

export const Typical: Story = {};

export const Large: Story = { args: reviews(FIGURES.large) };

export const ReviewsWithoutComments: Story = { args: reviews(EDGE_CASES.reviewsWithoutComments) };

export const MoreCommentsThanReviews: Story = { args: reviews(EDGE_CASES.moreCommentsThanReviews) };
