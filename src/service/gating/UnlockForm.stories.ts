import type { Meta, StoryObj } from '@storybook/vue3-vite';
import UnlockForm from './UnlockForm.vue';

const meta = {
  component: UnlockForm,
  args: { returnTo: '/', returnField: 'to', passwordField: 'password' },
  decorators: [() => ({ template: '<div class="gl-w-full gl-max-w-62"><story /></div>' })],
} satisfies Meta<typeof UnlockForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Refused: Story = {
  args: { refused: true },
};
