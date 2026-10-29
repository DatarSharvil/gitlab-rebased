import type { Meta, StoryObj } from '@storybook/vue3-vite';
import StorySurface from './StorySurface.vue';

const meta = {
  component: StorySurface,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof StorySurface>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Queued: Story = { args: { gathering: { kind: 'queued', position: 3, of: 9 } } };

export const Gathering: Story = { args: { gathering: { kind: 'sets', done: 4, of: 9, held: false } } };

export const WaitingOnGitLab: Story = { args: { gathering: { kind: 'sets', done: 4, of: 9, held: true } } };

export const Gathered: Story = { args: { gathering: { kind: 'whole', of: 9 } } };
