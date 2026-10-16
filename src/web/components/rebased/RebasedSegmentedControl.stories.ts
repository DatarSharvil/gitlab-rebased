import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { h } from 'vue';
import RebasedSegmentedControl from './RebasedSegmentedControl.vue';

type Look = 'separate' | 'joined' | 'compact';

const LOOKS: Look[] = ['separate', 'joined', 'compact'];

const OPTIONS = [
  { value: 'monthly', text: 'Monthly' },
  { value: 'milestone', text: 'By Milestone' },
  { value: 'weight', text: 'By Weight' },
] as const;

type Choice = (typeof OPTIONS)[number]['value'];

interface Args {
  look: Look;
  chosen: Choice;
}

const control = (args: Args, look: Look, choose: (chosen: Choice) => void) =>
  h(RebasedSegmentedControl, {
    options: OPTIONS,
    look,
    modelValue: args.chosen,
    'onUpdate:modelValue': (chosen: string) => choose(chosen as Choice),
  });

const meta = {
  argTypes: {
    look: { control: 'inline-radio', options: LOOKS },
    chosen: { control: 'inline-radio', options: OPTIONS.map(({ value }) => value) },
  },
  args: { look: 'separate', chosen: 'monthly' },
  render: (args) => {
    const [, updateArgs] = useArgs<Args>();

    return { setup: () => () => control(args, args.look, (chosen) => updateArgs({ chosen })) };
  },
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Looks: Story = {
  argTypes: { look: { table: { disable: true } } },
  render: (args) => {
    const [, updateArgs] = useArgs<Args>();

    return {
      setup: () => () =>
        h(
          'div',
          { class: 'gl-flex gl-flex-col gl-items-start gl-gap-5' },
          LOOKS.map((look) => control(args, look, (chosen) => updateArgs({ chosen }))),
        ),
    };
  },
};
