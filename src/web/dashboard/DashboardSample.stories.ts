import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import NewStoryGround from '~/service/surface/NewStoryGround.vue';
import { REST } from '~/service/surface/storyLights';
import { TREATMENT_ARG, type Treatment } from '~/service/surface/treatment';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedIcon from '../components/rebased/RebasedIcon.vue';
import KpiStrip from './KpiStrip.vue';
import TrendChart from './TrendChart.vue';

const KPIS = [
  { title: 'Merge requests', value: 39 },
  { title: 'Reviews', value: 103 },
  { title: 'Comments', value: 54 },
  { title: 'Issues', value: 84 },
];

const TREND = {
  categories: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  data: {
    authored: [2, 1, 3, 2, 1, 2, 3, 16, 2, 3, 2, 2],
    reviewed: [5, 4, 9, 7, 6, 8, 11, 21, 9, 10, 7, 6],
  },
};

const DESCRIPTION = 'Your year at GitLab, rebased. Discover your contributions, collaborations, and impact.';

const cards = () => [
  h(RebasedCard, null, () => h(KpiStrip, { kpis: KPIS, capabilities: EVERY_CAPABILITY })),
  h(RebasedCard, { title: 'Merge requests by month', description: 'Authored and reviewed' }, () =>
    h(TrendChart, { trend: TREND, view: 'monthly', valueAxis: 'Number of merge requests' }),
  ),
];

const today = () =>
  h('div', { class: 'gl-min-h-screen gl-w-full gl-max-w-[96rem] gl-mx-auto gl-px-5 gl-pt-11 gl-pb-12' }, [
    h('header', { class: 'gl-py-8 gl-text-center' }, [
      h('h1', { class: 'gl-flex gl-flex-col gl-items-center gl-gap-2 gl-heading-display gl-mb-0' }, [
        h('span', 'GitLab'),
        h('span', { class: 'gl-flex gl-items-center gl-gap-3' }, [
          h('span', 'Rebased'),
          h(RebasedIcon, { name: 'tanuki', size: 24 }),
          h('span', { class: 'gl-tabular-nums' }, '2026'),
        ]),
      ]),
      h('p', { class: 'gl-text-400 gl-leading-24 gl-text-subtle gl-max-w-62 gl-mx-auto gl-mt-5' }, DESCRIPTION),
    ]),
    h('div', { class: 'gl-flex gl-flex-col gl-gap-5' }, cards()),
  ]);

const fresh = () =>
  h('div', { class: 'rb-dash-page' }, [
    h(NewStoryGround, { gathering: REST, mode: 'dashboard' }),
    h('div', { class: 'rb-dash' }, [
      h('header', { class: 'title' }, [
        h('h1', { class: 'rb-cover' }, ['Rebased ', h('span', '2026')]),
        h('p', DESCRIPTION),
      ]),
      h('main', cards()),
    ]),
  ]);

const meta = {
  title: 'Dashboard/Sample',
  args: { treatment: 'today' },
  argTypes: TREATMENT_ARG,
  parameters: { layout: 'fullscreen' },
  render: (args) => ({
    setup: () => () => h('div', { key: args.treatment }, [args.treatment === 'new' ? fresh() : today()]),
  }),
} satisfies Meta<{ treatment: Treatment }>;

export default meta;

type Story = StoryObj<typeof meta>;

export const KpisAndTrend: Story = {};
