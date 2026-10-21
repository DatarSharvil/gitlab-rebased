import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { contentFrameMeta } from './frameStorybook';
import TotalMergeRequestsFrame from './TotalMergeRequestsFrame.vue';
import { totalMergeRequestsBlocks } from './totalMergeRequestsFrame';

const slice = ({ totalAuthoredMRs, totalReviewedMRs, uniqueProjects }: StoryFigures) => ({
  totalAuthoredMRs,
  totalReviewedMRs,
  uniqueProjects,
});

const meta = {
  title: 'Frames/Merge requests',
  ...contentFrameMeta(totalMergeRequestsBlocks),
  component: TotalMergeRequestsFrame,
  args: { ...slice(FIGURES.typical), progress: 1, flip: false },
} satisfies Meta<typeof TotalMergeRequestsFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: slice(FIGURES.zero) };

export const One: Story = { args: slice(FIGURES.one) };

export const Typical: Story = {};

export const Large: Story = { args: slice(FIGURES.large) };

export const SingleProject: Story = { args: slice(EDGE_CASES.singleProject) };
