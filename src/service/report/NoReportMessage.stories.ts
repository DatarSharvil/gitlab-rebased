import type { Meta, StoryObj } from '@storybook/vue3-vite';
import NoReportMessage from './NoReportMessage.vue';

const meta = {
  component: NoReportMessage,
  args: {
    subject: 'rebased-demo',
    year: '2019',
    years: [
      { year: '2026', gatheredAt: '2026-09-01T14:00:00.000Z' },
      { year: '2025', gatheredAt: '2026-01-03T08:00:00.000Z' },
    ],
  },
  decorators: [
    () => ({ template: '<div class="gl-text-center gl-text-base gl-leading-20 gl-text-default"><story /></div>' }),
  ],
} satisfies Meta<typeof NoReportMessage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NoOtherYears: Story = {
  args: { years: [] },
};

export const NoYearNamed: Story = {
  args: { year: undefined },
};
