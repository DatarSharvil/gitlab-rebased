import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import CodeReviewsFrame from './CodeReviewsFrame.vue';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';

const reviews = ({ totalReviewedMRs, totalComments }: StoryFigures) => ({ totalReviewedMRs, totalComments });

const meta = {
  component: CodeReviewsFrame,
  argTypes: PROGRESS_ARG_TYPES,
  args: { ...reviews(FIGURES.typical), progress: 1, flip: false },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof CodeReviewsFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: reviews(FIGURES.zero) };

export const One: Story = { args: reviews(FIGURES.one) };

export const Typical: Story = {};

export const TypicalNarrow: Story = { globals: NARROW };

export const TypicalWide: Story = { globals: WIDE };

export const Flipped: Story = { args: { flip: true }, globals: WIDE };

export const Large: Story = { args: reviews(FIGURES.large) };

export const LargeNarrow: Story = { args: reviews(FIGURES.large), globals: NARROW };

export const LargeWide: Story = { args: reviews(FIGURES.large), globals: WIDE };

export const ReviewsWithoutComments: Story = { args: reviews(EDGE_CASES.reviewsWithoutComments) };

export const MoreCommentsThanReviews: Story = { args: reviews(EDGE_CASES.moreCommentsThanReviews) };

export const CountingUp: Story = { args: { progress: 0.15 } };
