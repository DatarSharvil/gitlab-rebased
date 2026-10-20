import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { A_VIEWER, AN_APPLICATION, SIGNED_IN, SIGNED_OUT } from '../testing/stories';
import ViewerMenu from './ViewerMenu.vue';

const meta = {
  component: ViewerMenu,
  args: { application: AN_APPLICATION },
  parameters: { replies: SIGNED_OUT },
  decorators: [() => ({ template: '<div class="gl-flex gl-items-start gl-justify-end gl-min-h-80"><story /></div>' })],
} satisfies Meta<typeof ViewerMenu>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SignedIn: Story = { parameters: { replies: SIGNED_IN } };

export const MenuOpen: Story = {
  ...SignedIn,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: `Signed in as @${A_VIEWER.username}` }));
  },
};

export const MenuOpenWithoutAProfile: Story = {
  ...MenuOpen,
  parameters: { replies: { 'GET /session': { json: { viewer: { ...A_VIEWER, webUrl: null }, expiresIn: 3600 } } } },
};
