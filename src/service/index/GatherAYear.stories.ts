import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { A_VIEWER, askedForAGather, IN_AN_HOUR, refusing, theQueue, YEARS } from '../testing/stories';
import GatherAYear from './GatherAYear.vue';

const meta = {
  component: GatherAYear,
  args: { joinedAt: A_VIEWER.joinedAt, years: [], offersAGather: false },
} satisfies Meta<typeof GatherAYear>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const YearsHeld: Story = { args: { years: YEARS } };

export const Queued: Story = {
  parameters: { replies: theQueue({ state: 'queued', position: 3 }) },
  play: askedForAGather,
};

export const QueuedWithAGatherInBrowser: Story = { ...Queued, args: { offersAGather: true } };

export const Running: Story = {
  parameters: { replies: theQueue({ state: 'running', sets: 4, of: 11 }) },
  play: askedForAGather,
};

export const WaitingOnGitLab: Story = {
  parameters: { replies: theQueue({ state: 'waiting', until: IN_AN_HOUR, sets: 4, of: 11 }) },
  play: askedForAGather,
};

export const Stored: Story = {
  parameters: { replies: theQueue({ state: 'stored', at: `/${A_VIEWER.username}/2026` }) },
  play: askedForAGather,
};

export const Stopped: Story = { parameters: { replies: theQueue({ state: 'stopped' }) }, play: askedForAGather };

export const Refused: Story = {
  parameters: { replies: refusing(429, 'Ask again in ten minutes.') },
  play: askedForAGather,
};
