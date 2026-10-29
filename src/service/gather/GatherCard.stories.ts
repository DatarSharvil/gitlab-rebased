import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { AN_APPLICATION, ASKING, SIGNED_IN, SIGNED_OUT } from '../testing/stories';
import { TREATMENT_ARG } from '../surface/treatment';
import GatherCard from './GatherCard.vue';

const meta = {
  component: GatherCard,
  args: { application: AN_APPLICATION, treatment: 'today' },
  argTypes: TREATMENT_ARG,
  parameters: { layout: 'fullscreen', replies: SIGNED_OUT },
} satisfies Meta<typeof GatherCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Asking: Story = { parameters: { replies: ASKING } };

export const NoSignIn: Story = { args: { application: undefined } };

export const SignedIn: Story = { parameters: { replies: SIGNED_IN } };
