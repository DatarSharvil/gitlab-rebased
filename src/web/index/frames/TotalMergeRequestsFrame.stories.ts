import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { contentFrameMeta, NARROW, WIDE } from './frameStorybook';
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

export const TypicalNarrow: Story = { globals: NARROW };

export const TypicalWide: Story = { globals: WIDE };

export const Flipped: Story = { args: { flip: true }, globals: WIDE };

export const Large: Story = { args: slice(FIGURES.large) };

export const LargeNarrow: Story = { args: slice(FIGURES.large), globals: NARROW };

export const LargeWide: Story = { args: slice(FIGURES.large), globals: WIDE };

export const SingleProject: Story = { args: slice(EDGE_CASES.singleProject) };

export const CountingUp: Story = { args: { progress: 0.15 } };
