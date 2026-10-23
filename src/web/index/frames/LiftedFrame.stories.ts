import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { contentFrameMeta, stageOf } from './frameStorybook';
import LiftedFrame from './LiftedFrame.vue';
import { liftedStage } from './liftedStage';

const reviews = ({ totalReviewedMRs }: StoryFigures) => ({ totalReviewedMRs });

const reader = (figures: StoryFigures): Story => ({ args: reviews(figures), parameters: stageOf(figures) });

const meta = {
  title: 'Frames/Lifted',
  ...contentFrameMeta((cells, { totalReviewedMRs }) => liftedStage(cells, totalReviewedMRs)),
  component: LiftedFrame,
  args: { ...reviews(FIXTURES.guardian.figures), progress: 0.5 },
} satisfies Meta<typeof LiftedFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = reader(FIXTURES.minimum.figures);
export const Sparse: Story = reader(FIXTURES.sparse.figures);
export const Maximum: Story = reader(FIXTURES.maximum.figures);
export const Guardian: Story = reader(FIXTURES.guardian.figures);
export const Mentor: Story = reader(FIXTURES.mentor.figures);
export const Engine: Story = reader(FIXTURES.engine.figures);
export const Pioneer: Story = reader(FIXTURES.pioneer.figures);
export const Refactorer: Story = reader(FIXTURES.refactorer.figures);
export const Artisan: Story = reader(FIXTURES.artisan.figures);

export const OneReview: Story = reader(EDGE_CASES.oneReview);

export const ReviewsWithNothingMerged: Story = reader(EDGE_CASES.nothingMerged);
