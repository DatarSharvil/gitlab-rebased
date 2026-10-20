import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { h } from 'vue';
import RebasedFormSelect from './RebasedFormSelect.vue';

interface Args {
  label: string;
  selected: string;
  disabled: boolean;
}

const OPTIONS = [
  { value: 'month', text: 'Month' },
  { value: 'milestone', text: 'Milestone' },
  { value: 'weight', text: 'Weight' },
];

const meta = {
  args: { label: 'Group by', selected: 'month', disabled: false },
  render: (args) => {
    const [, updateArgs] = useArgs<Args>();

    return {
      setup: () => () =>
        h(RebasedFormSelect, {
          label: args.label,
          options: OPTIONS,
          disabled: args.disabled,
          modelValue: args.selected,
          'onUpdate:modelValue': (selected: string) => updateArgs({ selected }),
        }),
    };
  },
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = { args: { disabled: true } };
