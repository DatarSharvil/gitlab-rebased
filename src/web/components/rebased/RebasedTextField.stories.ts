import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { h } from 'vue';
import RebasedTextField from './RebasedTextField.vue';

const meta = {
  component: RebasedTextField,
  args: { modelValue: '', placeholder: 'Search usernames' },
  render: (args) => {
    const [, updateArgs] = useArgs();

    return {
      setup: () => () =>
        h('label', { class: 'gl-block gl-max-w-62' }, [
          h('span', { class: 'gl-sr-only' }, 'Usernames'),
          h(RebasedTextField, {
            ...args,
            'onUpdate:modelValue': (modelValue?: string) => updateArgs({ modelValue }),
          }),
        ]),
    };
  },
} satisfies Meta<typeof RebasedTextField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Typed: Story = { args: { modelValue: 'rebased-demo' } };

export const Password: Story = { args: { type: 'password', modelValue: 'hunter2', placeholder: undefined } };

export const Lines: Story = { args: { rows: 4, modelValue: 'rebased-demo\nanother-subject', placeholder: undefined } };
