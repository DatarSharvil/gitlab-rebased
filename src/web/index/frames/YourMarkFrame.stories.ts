import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { EDGE_CASES, FIXTURES, type StoryFixture } from './figureFixtures';
import { contentFrameMeta, stageFrom } from './frameStorybook';
import YourMarkFrame from './YourMarkFrame.vue';
import { yourMarkStage } from './yourMarkStage';

const markOf = ({ figures, capabilities }: StoryFixture) => ({
  totalAuthoredMRs: figures.totalAuthoredMRs,
  totalReviewedMRs: figures.totalReviewedMRs,
  totalLinesAdded: figures.totalLinesAdded,
  totalLinesDeleted: figures.totalLinesDeleted,
  totalMergedMRs: figures.totalMergedMRs,
  capabilities,
});

const reader = (fixture: StoryFixture): Story => ({ args: markOf(fixture), parameters: stageFrom(fixture) });

const meta = {
  title: 'Frames/Your mark',
  ...contentFrameMeta(yourMarkStage),
  component: YourMarkFrame,
  args: { ...markOf(FIXTURES.pioneer), progress: 1 },
} satisfies Meta<typeof YourMarkFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = reader(FIXTURES.minimum);
export const Sparse: Story = reader(FIXTURES.sparse);
export const Maximum: Story = reader(FIXTURES.maximum);
export const Guardian: Story = reader(FIXTURES.guardian);
export const Mentor: Story = reader(FIXTURES.mentor);
export const Engine: Story = reader(FIXTURES.engine);
export const Pioneer: Story = reader(FIXTURES.pioneer);
export const Refactorer: Story = reader(FIXTURES.refactorer);
export const Artisan: Story = reader(FIXTURES.artisan);

export const Shimmering: Story = { ...reader(FIXTURES.pioneer), args: { ...markOf(FIXTURES.pioneer), progress: 0.55 } };

export const NothingMerged: Story = reader({ ...FIXTURES.guardian, figures: EDGE_CASES.nothingMerged });
