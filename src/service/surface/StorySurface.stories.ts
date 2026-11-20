import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { IN_AN_HOUR } from '../testing/stories';
import StorySurface from './StorySurface.vue';

const meta = {
  component: StorySurface,
  args: { year: 2026, handle: 'a-viewer' },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof StorySurface>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Greeting: Story = { args: { greeting: 'Hello, builder.' } };

export const Queued: Story = { args: { gathering: { kind: 'queued', position: 3, of: 9 } } };

export const RunningPartWay: Story = { args: { gathering: { kind: 'sets', done: 4, of: 9 } } };

export const WaitingOnGitLab: Story = { args: { gathering: { kind: 'sets', done: 4, of: 9, until: IN_AN_HOUR } } };

export const Stored: Story = { args: { gathering: { kind: 'whole', of: 9 } } };

export const Stopped: Story = { args: { gathering: { kind: 'stopped' } } };
