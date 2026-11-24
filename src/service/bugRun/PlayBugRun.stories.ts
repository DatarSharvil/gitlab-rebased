import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { AN_APPLICATION, SIGNED_IN, SIGNED_OUT } from '../testing/stories';
import PlayBugRun from './PlayBugRun.vue';

const meta = {
  component: PlayBugRun,
  args: { application: AN_APPLICATION },
  parameters: { layout: 'fullscreen', replies: SIGNED_OUT },
} satisfies Meta<typeof PlayBugRun>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SignedOut: Story = {};

export const SignedIn: Story = {
  parameters: { replies: { ...SIGNED_IN, 'POST /bug-run/scores': { json: { kept: true } } } },
};
