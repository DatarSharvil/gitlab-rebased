import type { Decorator, Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { FIXTURE_YEAR, FIXTURES } from '../figureFixtures';
import StoryCanvas from '../StoryCanvas.vue';
import CoverFrame from './CoverFrame.vue';
import { coverStage } from './coverStage';
import { FRAME_HOLDER, FRAME_META } from './frameStorybook';
import { startStage } from './startStage';

const holdStage: Decorator = (story, { args }) => {
  const stage = {
    stages: [coverStage(), startStage({ firstMergedOn: null, firstMergedTitle: null })],
    frame: 0,
    progress: Number(args.progress ?? 0),
  };
  return {
    setup: () => () => h('div', { class: FRAME_HOLDER }, [h(StoryCanvas, stage), h(story())]),
  };
};

const reader = (fixture: keyof typeof FIXTURES) => ({ username: FIXTURES[fixture].subject.username });

const meta = {
  title: 'Frames/Cover',
  ...FRAME_META,
  decorators: [holdStage],
  component: CoverFrame,
  args: { ...reader('guardian'), gitlabYear: FIXTURE_YEAR, progress: 0 },
} satisfies Meta<typeof CoverFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = { args: reader('minimum') };
export const Sparse: Story = { args: reader('sparse') };
export const Maximum: Story = { args: reader('maximum') };
export const Guardian: Story = { args: reader('guardian') };
export const Mentor: Story = { args: reader('mentor') };
export const Engine: Story = { args: reader('engine') };
export const Pioneer: Story = { args: reader('pioneer') };
export const Refactorer: Story = { args: reader('refactorer') };
export const Artisan: Story = { args: reader('artisan') };

export const LongUsername: Story = { args: { username: 'a-very-long-username-from-a-self-managed-instance-2026' } };

export const FadingOut: Story = { args: { progress: 0.8 } };
