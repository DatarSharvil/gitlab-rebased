import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import RebasedLabel from './RebasedLabel.vue';
import RebasedTextField from './RebasedTextField.vue';

const meta = {
  component: RebasedLabel,
  args: { for: 'usernames', text: 'Usernames' },
  render: (args) => ({
    setup: () => () =>
      h('div', { class: 'gl-max-w-62' }, [h(RebasedLabel, args), h(RebasedTextField, { id: 'usernames' })]),
  }),
} satisfies Meta<typeof RebasedLabel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
