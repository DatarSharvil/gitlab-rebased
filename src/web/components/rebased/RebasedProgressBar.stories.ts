import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { ProgressBarVariant } from './progressBar';
import RebasedProgressBar from './RebasedProgressBar.vue';

interface Args {
  value: number;
  max: number;
  variant: ProgressBarVariant;
  label: string;
}

const meta = {
  args: { value: 40, max: 100, variant: 'success', label: 'Merged' },
  argTypes: {
    variant: { control: 'select', options: ['success', 'danger', 'warning', 'info', 'neutral', 'brand'] },
    value: { control: { type: 'range', min: 0, max: 100 } },
  },
  render: (args) => ({
    setup: () => () =>
      h('div', { class: 'gl-w-31' }, [
        h(RebasedProgressBar, { value: args.value, max: args.max, variant: args.variant, label: args.label }),
      ]),
  }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Danger: Story = { args: { variant: 'danger', value: 70, label: 'Failed' } };
