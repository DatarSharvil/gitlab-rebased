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
import { FRAME_HOLDER, FRAME_META, figuresStory } from './frameStorybook';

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

export const Minimum: Story = figuresStory(FIXTURES.minimum.figures);
export const Sparse: Story = figuresStory(FIXTURES.sparse.figures);
export const Maximum: Story = figuresStory(FIXTURES.maximum.figures);
export const Guardian: Story = figuresStory(FIXTURES.guardian.figures);
export const Mentor: Story = figuresStory(FIXTURES.mentor.figures);
export const Engine: Story = figuresStory(FIXTURES.engine.figures);
export const Pioneer: Story = figuresStory(FIXTURES.pioneer.figures);
export const Refactorer: Story = figuresStory(FIXTURES.refactorer.figures);
export const Artisan: Story = figuresStory(FIXTURES.artisan.figures);

export const NothingMerged: Story = figuresStory(EDGE_CASES.nothingMerged);
