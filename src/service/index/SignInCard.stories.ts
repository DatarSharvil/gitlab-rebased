import type { Meta, StoryObj } from '@storybook/vue3-vite';
import {
  A_VIEWER,
  AN_APPLICATION,
  ASKING,
  askedForAGather,
  holding,
  IN_AN_HOUR,
  SIGNED_IN,
  SIGNED_OUT,
  theQueue,
  YEARS,
} from '../testing/stories';
import { GITLAB_COM } from './contributing';
import SignInCard from './SignInCard.vue';

const meta = {
  component: SignInCard,
  args: { application: AN_APPLICATION, offersAGather: false },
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

const ON_GITLAB = { ...AN_APPLICATION, instanceUrl: GITLAB_COM };

export const ContributeSignedOut: Story = { args: { application: ON_GITLAB } };

export const ContributeSignedIn: Story = {
  args: { application: ON_GITLAB },
  parameters: { replies: { ...SIGNED_IN, ...holding(YEARS) } },
};

export const LookingForYears: Story = { parameters: { replies: { ...SIGNED_IN, '/years': 'pending' } } };

export const RunQueued: Story = {
  args: { offersAGather: true },
  parameters: { replies: { ...NOTHING_HELD, ...theQueue({ state: 'queued', position: 3, of: 9 }) } },
  play: askedForAGather,
};

export const RunRunning: Story = {
  parameters: { replies: { ...NOTHING_HELD, ...theQueue({ state: 'running', sets: 4, of: 9 }) } },
  play: askedForAGather,
};

export const RunWaitingOnGitLab: Story = {
  parameters: {
    replies: { ...NOTHING_HELD, ...theQueue({ state: 'waiting', until: IN_AN_HOUR, sets: 4, of: 9 }) },
  },
  play: askedForAGather,
};

export const RunStopped: Story = {
  parameters: { replies: { ...NOTHING_HELD, ...theQueue({ state: 'stopped' }) } },
  play: askedForAGather,
};

export const RunStored: Story = {
  parameters: {
    replies: { ...NOTHING_HELD, ...theQueue({ state: 'stored', at: `/${A_VIEWER.username}/2026`, of: 9 }) },
  },
  play: askedForAGather,
};
