import type { ComponentPropsAndSlots, Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { type FunctionalComponent, h } from 'vue';
import RebasedFormSelect from './RebasedFormSelect.vue';

type Props = ComponentPropsAndSlots<typeof RebasedFormSelect<string>>;

// Storybook's CSF3 types reject a generic component, and vue-tsc gives its props an index signature for attributes.
const FormSelect = RebasedFormSelect as FunctionalComponent<{
  [K in keyof Props as string extends K ? never : K]: Props[K];
}>;

const OPTIONS = [
  { value: 'month', text: 'Month' },
  { value: 'milestone', text: 'Milestone' },
  { value: 'weight', text: 'Weight' },
];

const meta = {
  component: FormSelect,
  argTypes: {
    modelValue: { control: 'inline-radio', options: OPTIONS.map(({ value }) => value) },
  },
  args: { label: 'Group by', options: OPTIONS, modelValue: 'month' },
  render: (args) => {
    const [, updateArgs] = useArgs();

    return {
      setup: () => () =>
        h(FormSelect, { ...args, 'onUpdate:modelValue': (modelValue: string) => updateArgs({ modelValue }) }),
    };
  },
} satisfies Meta<typeof FormSelect>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = { args: { disabled: true } };
