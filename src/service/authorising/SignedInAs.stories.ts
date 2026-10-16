import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { A_VIEWER } from '../testing/storyAnswers';
import type { Viewer } from './authorisation';
import SignedInAs from './SignedInAs.vue';

interface Args {
  viewer: Viewer;
}

const meta = {
  args: { viewer: A_VIEWER },
  render: (args) => ({ setup: () => () => h('div', { class: 'gl-max-w-31' }, h(SignedInAs, { ...args })) }),
} satisfies Meta<Args>;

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
