import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { A_VIEWER } from '../testing/stories';
import GateBar from './GateBar.vue';
import StorySurface from './StorySurface.vue';

const meta = {
  component: GateBar,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof GateBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SignIn: Story = {
  render: () => () =>
    h(StorySurface, { greeting: 'Hello, builder.' }, { bar: () => h(GateBar, () => 'Sign in with GitLab') }),
};

export const Start: Story = {
  render: () => () =>
    h(StorySurface, { gathering: { kind: 'whole', of: 9 }, year: 2026, handle: A_VIEWER.username }, () =>
      h(GateBar, { start: true, href: `/${A_VIEWER.username}/2026`, 'data-loader-action': '' }, () => 'Start your run'),
    ),
};
