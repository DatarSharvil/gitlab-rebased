import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { Application } from '../authorising/authorisation';
import {
  A_VIEWER,
  AN_APPLICATION,
  ASKING,
  holding,
  SIGNED_IN,
  SIGNED_OUT,
  theQueue,
  YEARS,
} from '../testing/storyAnswers';
import SignInCard from './SignInCard.vue';

interface Args {
  application?: Application;
  offersAGather: boolean;
}

const meta = {
  args: { application: AN_APPLICATION, offersAGather: false },
  parameters: { answers: SIGNED_OUT },
  render: (args) => ({ setup: () => () => h(SignInCard, { ...args }) }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

const asked: Story['play'] = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole('button', { name: /^Gather my \d{4}$/ }));
};

export const Default: Story = {};

export const Asking: Story = { parameters: { answers: ASKING } };

export const NoSignIn: Story = { args: { application: undefined } };

export const SignedInNothingHeld: Story = { parameters: { answers: { ...SIGNED_IN, ...holding([]) } } };

export const SignedInYearsHeld: Story = {
  parameters: { answers: { ...SIGNED_IN, ...holding(YEARS) } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByText('My years (2)'));
  },
};

export const LookingForYears: Story = { parameters: { answers: { ...SIGNED_IN, '/years': 'pending' } } };

export const RunQueued: Story = {
  args: { offersAGather: true },
  parameters: { answers: { ...SIGNED_IN, ...holding([]), ...theQueue({ state: 'queued', position: 3 }) } },
  play: asked,
};

export const RunStored: Story = {
  parameters: {
    answers: {
      ...SIGNED_IN,
      ...holding([]),
      ...theQueue({ state: 'stored', at: `/${A_VIEWER.username}/2026` }),
    },
  },
  play: asked,
};
