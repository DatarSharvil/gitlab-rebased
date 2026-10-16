import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { h } from 'vue';
import RebasedToggle from './RebasedToggle.vue';

interface Args {
  label: string;
  on: boolean;
}

const meta = {
  args: { label: 'Rebased', on: false },
  render: (args) => {
    const [, updateArgs] = useArgs<Args>();

    return {
      setup: () => () =>
        h(RebasedToggle, {
          label: args.label,
          modelValue: args.on,
          'onUpdate:modelValue': (on: boolean) => updateArgs({ on }),
        }),
    };
  },
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const On: Story = { args: { on: true } };
