import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { Application } from '../authorising/authorisation';
import { AN_APPLICATION, ASKING, SIGNED_IN, SIGNED_OUT } from '../testing/storyAnswers';
import GatherCard from './GatherCard.vue';

interface Args {
  application?: Application;
}

const meta = {
  args: { application: AN_APPLICATION },
  parameters: { answers: SIGNED_OUT },
  render: (args) => ({ setup: () => () => h(GatherCard, { ...args }) }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Asking: Story = { parameters: { answers: ASKING } };

export const NoSignIn: Story = { args: { application: undefined } };

export const SignedIn: Story = { parameters: { answers: SIGNED_IN } };
