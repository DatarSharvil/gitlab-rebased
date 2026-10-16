import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { Application } from '../authorising/authorisation';
import {
  A_VIEWER,
  AN_APPLICATION,
  IN_AN_HOUR,
  refusing,
  SIGNED_IN,
  SIGNED_OUT,
  theQueue,
} from '../testing/storyAnswers';
import GetGraph from './GetGraph.vue';

interface Args {
  application?: Application;
  account?: number;
  year: string;
  requests: number;
}

const meta = {
  args: { application: AN_APPLICATION, account: A_VIEWER.id, year: '2025', requests: 240 },
  render: (args) => ({ setup: () => () => h(GetGraph, { ...args }) }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { parameters: { answers: { ...SIGNED_IN, '/runs': { status: 404 } } } };

export const Queued: Story = {
  parameters: { answers: { ...SIGNED_IN, ...theQueue({ state: 'queued', position: 2 }) } },
};

export const Running: Story = {
  parameters: { answers: { ...SIGNED_IN, ...theQueue({ state: 'running', sets: 1, of: 1 }) } },
};

export const WaitingOnGitLab: Story = {
  parameters: { answers: { ...SIGNED_IN, ...theQueue({ state: 'waiting', until: IN_AN_HOUR, sets: 0, of: 1 }) } },
};

export const Stopped: Story = { parameters: { answers: { ...SIGNED_IN, ...theQueue({ state: 'stopped' }) } } };

export const Refused: Story = {
  parameters: { answers: { ...SIGNED_IN, ...refusing(429, 'Ask again in ten minutes.') } },
};

export const SomeoneElses: Story = { args: { account: A_VIEWER.id + 1 }, parameters: { answers: SIGNED_IN } };

export const SignedOut: Story = { parameters: { answers: SIGNED_OUT } };
