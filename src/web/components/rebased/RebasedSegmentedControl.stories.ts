import type { ComponentPropsAndSlots, Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { type FunctionalComponent, h } from 'vue';
import RebasedSegmentedControl from './RebasedSegmentedControl.vue';

type Props = ComponentPropsAndSlots<typeof RebasedSegmentedControl<string>>;

// Storybook's CSF3 types reject a generic component, and vue-tsc gives its props an index signature for attributes.
const SegmentedControl = RebasedSegmentedControl as FunctionalComponent<{
  [K in keyof Props as string extends K ? never : K]: Props[K];
}>;

const LOOKS: NonNullable<Props['look']>[] = ['separate', 'joined', 'compact'];

const OPTIONS = [
  { value: 'monthly', text: 'Monthly' },
  { value: 'milestone', text: 'By milestone' },
  { value: 'weight', text: 'By weight' },
];

const controlFor = (args: Props) => {
  const [, updateArgs] = useArgs();

  return (look: Props['look']) =>
    h(SegmentedControl, { ...args, look, 'onUpdate:modelValue': (modelValue: string) => updateArgs({ modelValue }) });
};

const meta = {
  component: SegmentedControl,
  argTypes: {
    modelValue: { control: 'inline-radio', options: OPTIONS.map(({ value }) => value) },
  },
  args: { options: OPTIONS, modelValue: 'monthly' },
  render: (args) => {
    const control = controlFor(args);

    return { setup: () => () => control(args.look) };
  },
} satisfies Meta<typeof SegmentedControl>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Looks: Story = {
  argTypes: { look: { table: { disable: true } } },
  render: (args) => {
    const control = controlFor(args);

    return {
      setup: () => () => h('div', { class: 'gl-flex gl-flex-col gl-items-start gl-gap-5' }, LOOKS.map(control)),
    };
  },
};
