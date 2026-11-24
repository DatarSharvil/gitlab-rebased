import type { Meta, StoryObj } from '@storybook/vue3-vite';
import RunnerSheet, { type RunnerMotion } from './RunnerSheet.vue';

const MOTIONS: RunnerMotion[] = ['sheet', 'idle', 'run', 'jump', 'glide', 'double-jump', 'beam-in', 'beam-out'];

const meta = {
  title: 'Runner',
  component: RunnerSheet,
  parameters: { layout: 'centered' },
  argTypes: {
    motion: { control: { type: 'inline-radio' }, options: MOTIONS },
    scale: {
      control: { type: 'range', min: 0, max: 12, step: 1 },
      description: '0 draws at the scale the game would use in this window',
    },
    face: { control: { type: 'inline-radio' }, options: [1, -1] },
    collected: { control: { type: 'range', min: 0, max: 8, step: 1 } },
    flare: { control: { type: 'range', min: 0, max: 1, step: 0.05 } },
  },
  args: { motion: 'sheet', scale: 0, face: 1, collected: 0, flare: 0, light: true, still: false, grid: false },
} satisfies Meta<typeof RunnerSheet>;

export default meta;

type Story = StoryObj<typeof meta>;

const moving = (motion: RunnerMotion, args: Partial<Story['args']> = {}): Story => ({
  args: { motion, ...args },
  tags: ['live'],
});

export const Sheet: Story = moving('sheet');
export const Idle: Story = moving('idle');
export const Run: Story = moving('run');
export const Jump: Story = moving('jump');
export const Glide: Story = moving('glide');
export const DoubleJump: Story = moving('double-jump');
export const BeamIn: Story = moving('beam-in');
export const BeamOut: Story = moving('beam-out');
export const Collected: Story = moving('run', { collected: 8 });
export const Flare: Story = moving('run', { flare: 1 });
export const Pixels: Story = { args: { motion: 'sheet', scale: 8, still: true, grid: true, light: false } };
