import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { h } from 'vue';
import RebasedToggle from './RebasedToggle.vue';

const meta = {
  component: RebasedToggle,
  args: { label: 'Rebased', modelValue: false },
  render: (args) => {
    const [, updateArgs] = useArgs();

    return {
      setup: () => () =>
        h(RebasedToggle, { ...args, 'onUpdate:modelValue': (modelValue: boolean) => updateArgs({ modelValue }) }),
    };
  },
} satisfies Meta<typeof RebasedToggle>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const On: Story = { args: { modelValue: true } };
