import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { contentFrameMeta, stageOf } from './frameStorybook';
import MultiplyFrame from './MultiplyFrame.vue';
import { multiplyStage } from './multiplyStage';

const slice = ({ totalMergedMRs, longestOpen }: StoryFigures) => ({ totalMergedMRs, longestOpen });

const storyOf = (figures: StoryFigures) => ({ args: slice(figures), parameters: stageOf(figures) });

const meta = {
  title: 'Frames/Multiply',
  ...contentFrameMeta(multiplyStage),
  component: MultiplyFrame,
  args: { ...slice(FIXTURES.guardian.figures), progress: 0.85 },
} satisfies Meta<typeof MultiplyFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = storyOf(FIXTURES.minimum.figures);
export const Sparse: Story = storyOf(FIXTURES.sparse.figures);
export const Maximum: Story = storyOf(FIXTURES.maximum.figures);
export const Guardian: Story = storyOf(FIXTURES.guardian.figures);
export const Mentor: Story = storyOf(FIXTURES.mentor.figures);
export const Engine: Story = storyOf(FIXTURES.engine.figures);
export const Pioneer: Story = storyOf(FIXTURES.pioneer.figures);
export const Refactorer: Story = storyOf(FIXTURES.refactorer.figures);
export const Artisan: Story = storyOf(FIXTURES.artisan.figures);

export const NothingMerged: Story = storyOf(EDGE_CASES.nothingMerged);

export const Doubling: Story = {
  ...storyOf(FIXTURES.engine.figures),
  args: { ...slice(FIXTURES.engine.figures), progress: 0.3 },
};

export const LongestOpenWithheld: Story = storyOf({ ...FIXTURES.guardian.figures, longestOpen: null });

export const PowerOfTwo: Story = storyOf({ ...FIXTURES.guardian.figures, totalMergedMRs: 64 });
