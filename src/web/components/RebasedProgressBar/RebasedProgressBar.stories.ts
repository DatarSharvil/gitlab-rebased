import type { Meta, StoryObj } from '@storybook/vue3-vite';
import RebasedProgressBar from './RebasedProgressBar.vue';

const meta = {
  component: RebasedProgressBar,
  argTypes: {
    value: { control: { type: 'range', min: 0, max: 100 } },
  },
  args: { value: 40, label: 'Merged' },
  decorators: [() => ({ template: '<div class="gl-w-31"><story /></div>' })],
} satisfies Meta<typeof RebasedProgressBar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Danger: Story = { args: { variant: 'danger', value: 70, label: 'Failed' } };
