import type { Decorator, Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import StoryGround from '../StoryGround.vue';
import StoryStage from '../StoryStage.vue';
import { type FrameStage, stageCells } from '../stage';
import { discLayout } from '../stageLayouts';
import type { StoryFigures } from '../storyFigures';
import { FINALE_LENGTH } from '../storyFrames';
import { pinnedStage } from '../timeline';
import FinaleFrame from './FinaleFrame.vue';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { finaleStage } from './finaleStage';
import { FRAME_HOLDER, FRAME_META, stageOf } from './frameStorybook';

const before = (merged: number): FrameStage => {
  const cells = stageCells(merged);
  return { label: '', side: 'right', cells, place: discLayout(cells.count), lead: Math.max(0, cells.count - 1) };
};

const holdStage: Decorator = (story, { args, parameters }) => {
  const figures: StoryFigures = parameters.figures ?? FIXTURES.guardian.figures;
  const previous = before(figures.totalMergedMRs);
  const stage = {
    stages: [previous, finaleStage(previous)],
    frame: 1,
    progress: pinnedStage(Number(args.progress ?? 1), FINALE_LENGTH),
  };
  return {
    setup: () => () => h('div', { class: FRAME_HOLDER }, [h(story()), h(StoryGround, stage), h(StoryStage, stage)]),
  };
};

const meta = {
  title: 'Frames/Finale',
  ...FRAME_META,
  decorators: [holdStage],
  component: FinaleFrame,
  args: { progress: 0.6 },
} satisfies Meta<typeof FinaleFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = { parameters: stageOf(FIXTURES.minimum.figures) };
export const Sparse: Story = { parameters: stageOf(FIXTURES.sparse.figures) };
export const Maximum: Story = { parameters: stageOf(FIXTURES.maximum.figures) };
export const Guardian: Story = { parameters: stageOf(FIXTURES.guardian.figures) };
export const Mentor: Story = { parameters: stageOf(FIXTURES.mentor.figures) };
export const Engine: Story = { parameters: stageOf(FIXTURES.engine.figures) };
export const Pioneer: Story = { parameters: stageOf(FIXTURES.pioneer.figures) };
export const Refactorer: Story = { parameters: stageOf(FIXTURES.refactorer.figures) };
export const Artisan: Story = { parameters: stageOf(FIXTURES.artisan.figures) };

export const NothingMerged: Story = { parameters: stageOf(EDGE_CASES.nothingMerged) };
