import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { TREATMENT_ARG } from '~/service/surface/treatment';
import DashboardSample from './DashboardSample.vue';

const meta = {
  title: 'Dashboard/Sample',
  component: DashboardSample,
  args: { treatment: 'today' },
  argTypes: TREATMENT_ARG,
  parameters: { layout: 'fullscreen' },
  render: (args) => ({
    setup: () => () => h(DashboardSample, { key: args.treatment, treatment: args.treatment }),
  }),
} satisfies Meta<typeof DashboardSample>;

export default meta;

type Story = StoryObj<typeof meta>;

export const KpisAndTrend: Story = {};
