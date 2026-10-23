import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import BlankPageFrame from './BlankPageFrame.vue';
import { blankPageStage } from './blankPageStage';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { contentFrameMeta, stageOf } from './frameStorybook';

const meta = {
  title: 'Frames/Blank page',
  ...contentFrameMeta(blankPageStage),
  component: BlankPageFrame,
  args: { firstMergedOn: FIXTURES.guardian.figures.firstMergedOn, progress: 0.5 },
} satisfies Meta<typeof BlankPageFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

const reader = (figures: StoryFigures): Story => ({
  args: { firstMergedOn: figures.firstMergedOn },
  parameters: stageOf(figures),
});

export const Minimum = reader(FIXTURES.minimum.figures);
export const Sparse = reader(FIXTURES.sparse.figures);
export const Maximum = reader(FIXTURES.maximum.figures);
export const Guardian = reader(FIXTURES.guardian.figures);
export const Mentor = reader(FIXTURES.mentor.figures);
export const Engine = reader(FIXTURES.engine.figures);
export const Pioneer = reader(FIXTURES.pioneer.figures);
export const Refactorer = reader(FIXTURES.refactorer.figures);
export const Artisan = reader(FIXTURES.artisan.figures);

export const NothingMerged = reader(EDGE_CASES.nothingMerged);

export const FirstMergeWithheld: Story = {
  args: { firstMergedOn: null },
  parameters: stageOf(FIXTURES.guardian.figures),
};

export const LateInTheYear: Story = {
  args: { firstMergedOn: '2026-12-31' },
  parameters: stageOf(FIXTURES.minimum.figures),
};
