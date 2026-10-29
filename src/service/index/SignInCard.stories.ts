import type { Meta, StoryObj } from '@storybook/vue3-vite';
import {
  A_VIEWER,
  AN_APPLICATION,
  ASKING,
  askedForAGather,
  holding,
  SIGNED_IN,
  SIGNED_OUT,
  theQueue,
  YEARS,
} from '../testing/stories';
import { TREATMENT_ARG } from '../surface/treatment';
import SignInCard from './SignInCard.vue';

const meta = {
  component: SignInCard,
  args: { application: AN_APPLICATION, offersAGather: false, treatment: 'today' },
  argTypes: TREATMENT_ARG,
  parameters: { layout: 'fullscreen', replies: SIGNED_OUT },
} satisfies Meta<typeof SignInCard>;

export default meta;

type Story = StoryObj<typeof meta>;

const NOTHING_HELD = { ...SIGNED_IN, ...holding([]) };

export const Default: Story = {};

export const Asking: Story = { parameters: { replies: ASKING } };

export const NoSignIn: Story = { args: { application: undefined } };

export const SignedInNothingHeld: Story = { parameters: { replies: NOTHING_HELD } };

export const SignedInYearsHeld: Story = {
  parameters: { replies: { ...SIGNED_IN, ...holding(YEARS) } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByText('My years (2)'));
  },
};

export const LookingForYears: Story = { parameters: { replies: { ...SIGNED_IN, '/years': 'pending' } } };

export const RunQueued: Story = {
  args: { offersAGather: true },
  parameters: { replies: { ...NOTHING_HELD, ...theQueue({ state: 'queued', position: 3 }) } },
  play: askedForAGather,
};

export const RunStored: Story = {
  parameters: { replies: { ...NOTHING_HELD, ...theQueue({ state: 'stored', at: `/${A_VIEWER.username}/2026` }) } },
  play: askedForAGather,
};
