// PROTOTYPE, throwaway: SignInCard's stories, replies and plays reused, in either treatment.
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h, ref } from 'vue';
import type { Application } from '../authorising/authorisation';
import { pause, type Script, scripted } from './flow.prototype';
import SignInCardPrototype from './SignInCard.prototype.vue';
import * as Today from './SignInCard.stories';
import SignInCard from './SignInCard.vue';
import { asToday, TREATMENT, type Treatment } from './treatment.prototype';

interface Args {
  application?: Application;
  offersAGather?: boolean;
  treatment: Treatment;
}

const meta = {
  title: 'Prototype/SignInCard',
  args: { ...Today.default.args, ...TREATMENT.args },
  argTypes: TREATMENT.argTypes,
  parameters: { ...Today.default.parameters, ...TREATMENT.parameters },
  render: (args) => ({
    setup: () => () => {
      const { treatment, ...props } = args;
      return treatment === 'today' ? asToday(h(SignInCard, props)) : h(SignInCardPrototype, props);
    },
  }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { ...Today.Default };
export const Asking: Story = { ...Today.Asking };
export const NoSignIn: Story = { ...Today.NoSignIn };
export const SignedInNothingHeld: Story = { ...Today.SignedInNothingHeld };
export const SignedInYearsHeld: Story = { ...Today.SignedInYearsHeld } as Story;
export const LookingForYears: Story = { ...Today.LookingForYears };
export const RunQueued: Story = { ...Today.RunQueued } as Story;
export const RunStored: Story = { ...Today.RunStored } as Story;

const flow: Script = { signedIn: false, poll: 0 };
const mounted = ref(0);

/** Not one of the service's states: signed out, back from GitLab signed in, then a whole server run. */
export const PrototypeTheWholeFlow: Story = {
  beforeEach: () => {
    Object.assign(flow, { signedIn: false, poll: 0 });
    mounted.value = 0;
    return scripted(flow)();
  },
  render: (args) => ({
    setup: () => () => {
      const { treatment, ...props } = args;
      const card = { ...props, key: mounted.value };
      return treatment === 'today' ? asToday(h(SignInCard, card)) : h(SignInCardPrototype, card);
    },
  }),
  play: async ({ canvas, userEvent }) => {
    await canvas.findByRole('button', { name: 'Sign in with GitLab' });
    await pause(3000);
    // The real button leaves for GitLab; this is the page coming back signed in.
    flow.signedIn = true;
    mounted.value += 1;
    await pause(3000);
    await userEvent.click(await canvas.findByRole('button', { name: /^Gather my \d{4}$/ }));
  },
};
