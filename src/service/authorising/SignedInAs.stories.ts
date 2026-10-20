import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { A_VIEWER } from '../testing/stories';
import SignedInAs from './SignedInAs.vue';

const meta = {
  component: SignedInAs,
  args: { viewer: A_VIEWER },
  decorators: [() => ({ template: '<div class="gl-max-w-31"><story /></div>' })],
} satisfies Meta<typeof SignedInAs>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ALongName: Story = {
  args: {
    viewer: {
      ...A_VIEWER,
      username: 'a-viewer-with-a-username-longer-than-the-card',
      name: 'A Viewer Whose Name Runs Longer Than The Card Is Wide',
    },
  },
};
