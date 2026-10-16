import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { Application } from '../authorising/authorisation';
import { A_VIEWER, AN_APPLICATION, SIGNED_IN, SIGNED_OUT } from '../testing/storyAnswers';
import ViewerMenu from './ViewerMenu.vue';

interface Args {
  application: Application;
}

const meta = {
  args: { application: AN_APPLICATION },
  parameters: { answers: SIGNED_OUT },
  render: (args) => ({
    setup: () => () =>
      h('div', { class: 'gl-flex gl-items-start gl-justify-end gl-min-h-80' }, h(ViewerMenu, { ...args })),
  }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

const opened: Story['play'] = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole('button', { name: `Signed in as @${A_VIEWER.username}` }));
};

export const Default: Story = {};

export const SignedIn: Story = { parameters: { answers: SIGNED_IN } };

export const MenuOpen: Story = { parameters: { answers: SIGNED_IN }, play: opened };

export const MenuOpenWithoutAProfile: Story = {
  parameters: {
    answers: { ...SIGNED_IN, 'GET /session': { json: { viewer: { ...A_VIEWER, webUrl: null }, expiresIn: 3600 } } },
  },
  play: opened,
};
