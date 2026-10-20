import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { A_VIEWER, AN_APPLICATION, IN_AN_HOUR, refusing, SIGNED_IN, SIGNED_OUT, theQueue } from '../testing/stories';
import GetGraph from './GetGraph.vue';

const meta = {
  component: GetGraph,
  args: { application: AN_APPLICATION, account: A_VIEWER.id, year: '2025', requests: 240 },
} satisfies Meta<typeof GetGraph>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { parameters: { replies: { ...SIGNED_IN, '/runs': { status: 404 } } } };

export const Queued: Story = {
  parameters: { replies: { ...SIGNED_IN, ...theQueue({ state: 'queued', position: 2 }) } },
};

export const Running: Story = {
  parameters: { replies: { ...SIGNED_IN, ...theQueue({ state: 'running', sets: 1, of: 1 }) } },
};

export const WaitingOnGitLab: Story = {
  parameters: { replies: { ...SIGNED_IN, ...theQueue({ state: 'waiting', until: IN_AN_HOUR, sets: 0, of: 1 }) } },
};

export const Stopped: Story = { parameters: { replies: { ...SIGNED_IN, ...theQueue({ state: 'stopped' }) } } };

export const Refused: Story = {
  parameters: { replies: { ...SIGNED_IN, ...refusing(429, 'Ask again in ten minutes.') } },
};

export const SomeoneElses: Story = { args: { account: A_VIEWER.id + 1 }, parameters: { replies: SIGNED_IN } };

export const SignedOut: Story = { parameters: { replies: SIGNED_OUT } };
