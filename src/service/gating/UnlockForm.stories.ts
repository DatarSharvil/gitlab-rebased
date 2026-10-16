import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import UnlockForm from './UnlockForm.vue';

interface Args {
  returnTo: string;
  returnField: string;
  passwordField: string;
  refused?: boolean;
}

const meta = {
  args: { returnTo: '/', returnField: 'to', passwordField: 'password' },
  render: (args) => ({
    setup: () => () => h('div', { class: 'gl-w-full gl-max-w-62' }, [h(UnlockForm, { ...args })]),
  }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Refused: Story = {
  args: { refused: true },
};
