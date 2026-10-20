import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import RebasedStat from './RebasedStat.vue';
import { statGridClasses } from './stat';

interface Args {
  title: string;
  value: number;
  unit: string;
  description: string;
  countUp: boolean;
  decimalPlaces: number;
}

const meta = {
  args: { title: 'Total pipelines', value: 1372, unit: '', description: '', countUp: true, decimalPlaces: 0 },
  render: (args) => ({
    setup: () => () =>
      h('div', { class: 'gl-w-26' }, [
        h(RebasedStat, { ...args, unit: args.unit || undefined, description: args.description || undefined }),
      ]),
  }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const UnitAndDescription: Story = {
  args: {
    title: 'Success rate',
    value: 87.5,
    unit: '%',
    description: 'Share of all pipelines that passed',
    decimalPlaces: 1,
  },
};

export const Grid: Story = {
  render: () => ({
    setup: () => () =>
      h('div', { class: statGridClasses(4) }, [
        h(RebasedStat, { title: 'Total authored', value: 94, countUp: true }),
        h(RebasedStat, { title: 'Time to merge', value: 188.8, unit: 'hrs', decimalPlaces: 1, countUp: true }),
        h(RebasedStat, { title: 'Total commits', value: 1102, countUp: true }),
        h(RebasedStat, { title: 'Projects', value: 'N/A' }),
      ]),
  }),
};
