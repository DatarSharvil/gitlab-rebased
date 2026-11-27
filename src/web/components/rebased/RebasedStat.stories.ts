import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import RebasedStat from './RebasedStat.vue';
import { statGridClasses } from './stat';

const meta = {
  component: RebasedStat,
  argTypes: { value: { control: 'number' } },
  args: { title: 'Total pipelines', value: 1372, countUp: true },
} satisfies Meta<typeof RebasedStat>;

export default meta;

type Story = StoryObj<typeof meta>;

const narrow: Story['decorators'] = [() => ({ template: '<div class="gl-w-26"><story /></div>' })];

export const Default: Story = { decorators: narrow };

export const UnitAndDescription: Story = {
  args: {
    title: 'Success rate',
    value: 87.5,
    unit: '%',
    description: 'Share of all pipelines that passed',
    decimalPlaces: 1,
  },
  decorators: narrow,
};

export const AsOnePhrase: Story = {
  args: { title: undefined, value: 37, unit: 'languages', description: 'across 1,240 changed files' },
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

export const HairlineGrid: Story = {
  render: () => ({
    setup: () => () =>
      h('div', { class: statGridClasses(4, 'hairline') }, [
        h(RebasedStat, { title: 'Total authored', value: 94, variant: 'hairline' }),
        h(RebasedStat, { title: 'Time to merge', value: 188.8, unit: 'hrs', decimalPlaces: 1, variant: 'hairline' }),
        h(RebasedStat, { title: 'Total commits', value: 1102, variant: 'hairline' }),
        h(RebasedStat, { title: 'Projects', value: 'N/A', variant: 'hairline' }),
      ]),
  }),
};
