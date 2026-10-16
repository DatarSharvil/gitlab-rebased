import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { YearHeld } from '../serving/yourYears';
import { A_VIEWER, IN_AN_HOUR, refusing, theQueue, YEARS } from '../testing/storyAnswers';
import GatherAYear from './GatherAYear.vue';

interface Args {
  joinedAt: string;
  years: readonly YearHeld[];
  offersAGather: boolean;
}

const meta = {
  args: { joinedAt: A_VIEWER.joinedAt, years: [], offersAGather: false },
  render: (args) => ({ setup: () => () => h(GatherAYear, { ...args }) }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

const asked: Story['play'] = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole('button', { name: /^Gather my \d{4}$/ }));
};

export const Default: Story = {};

export const YearsHeld: Story = { args: { years: YEARS } };

export const Queued: Story = { parameters: { answers: theQueue({ state: 'queued', position: 3 }) }, play: asked };

export const QueuedWithAGatherInBrowser: Story = {
  args: { offersAGather: true },
  parameters: { answers: theQueue({ state: 'queued', position: 3 }) },
  play: asked,
};

export const Running: Story = {
  parameters: { answers: theQueue({ state: 'running', sets: 4, of: 11 }) },
  play: asked,
};

export const WaitingOnGitLab: Story = {
  parameters: { answers: theQueue({ state: 'waiting', until: IN_AN_HOUR, sets: 4, of: 11 }) },
  play: asked,
};

export const Stored: Story = {
  parameters: { answers: theQueue({ state: 'stored', at: `/${A_VIEWER.username}/2026` }) },
  play: asked,
};

export const Stopped: Story = { parameters: { answers: theQueue({ state: 'stopped' }) }, play: asked };

export const Refused: Story = { parameters: { answers: refusing(429, 'Ask again in ten minutes.') }, play: asked };
