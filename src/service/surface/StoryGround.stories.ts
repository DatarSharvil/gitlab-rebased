import type { Meta, StoryObj } from '@storybook/vue3-vite';
import FrameShell from '~/web/index/frames/FrameShell.vue';
import StoryGround from './StoryGround.vue';

const meta = {
  component: StoryGround,
  args: { gathering: { kind: 'rest' } },
  parameters: { layout: 'fullscreen' },
  decorators: [
    () => ({ components: { FrameShell }, template: '<FrameShell class="gl-min-h-svh"><story /></FrameShell>' }),
  ],
} satisfies Meta<typeof StoryGround>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Queued: Story = { args: { gathering: { kind: 'queued', position: 4 } } };

export const Sets: Story = { args: { gathering: { kind: 'sets', done: 4, of: 9, held: false } } };

export const WaitingOnGitLab: Story = { args: { gathering: { kind: 'sets', done: 4, of: 9, held: true } } };

export const Whole: Story = { args: { gathering: { kind: 'whole', of: 9 } } };
