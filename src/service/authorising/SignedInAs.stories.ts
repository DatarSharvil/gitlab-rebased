import type { Meta, StoryObj } from '@storybook/vue3-vite';
import StorySurface from '../surface/StorySurface.vue';
import { A_VIEWER } from '../testing/stories';
import SignedInAs from './SignedInAs.vue';

const meta = {
  component: SignedInAs,
  args: { viewer: A_VIEWER },
  parameters: { layout: 'fullscreen' },
  decorators: [() => ({ components: { StorySurface }, template: '<StorySurface><story /></StorySurface>' })],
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
