// PROTOTYPE for #573, throwaway: one story hosting the three variants of the diff stats language section.
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { useArgs } from 'storybook/preview-api';
import { h } from 'vue';
import { PAGE_CONTAINER } from '../components/pageContainer';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import DiffStatsPrototype from './code/prototype/DiffStatsPrototype.vue';
import { PROTOTYPE_DIFFS } from './code/prototype/diffStatsPrototype';

const meta = {
  title: 'Prototype/573 diff stats',
  parameters: { layout: 'fullscreen' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['A', 'B', 'C', 'D'] },
    top: { control: { type: 'range', min: 4, max: 10 } },
  },
  args: { variant: 'D', top: 8 },
  render: (args) => {
    const [, updateArgs] = useArgs();
    return {
      setup: () => () =>
        h('div', { class: `gl-pt-7 gl-pb-11 ${PAGE_CONTAINER}` }, [
          h('div', { class: 'gl-grid gl-grid-cols-1 lg:gl-grid-cols-2 gl-gap-5 gl-items-start' }, [
            h(RebasedCard, { title: 'GitLab CI stats' }, () => '(neighbour on the dashboard, placeholder)'),
            h(DiffStatsPrototype, {
              ...PROTOTYPE_DIFFS,
              top: args.top,
              variant: args.variant,
              'onUpdate:variant': (variant: string) => updateArgs({ variant }),
            }),
          ]),
        ]),
    };
  },
} satisfies Meta<{ variant: string; top: number }>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Variants: Story = {};
