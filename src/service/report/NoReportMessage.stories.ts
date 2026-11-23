import type { Meta, StoryObj } from '@storybook/vue3-vite';
import NoReportMessage from './NoReportMessage.vue';

const meta = {
  component: NoReportMessage,
  args: {
    subject: 'rebased-demo',
    year: '2024',
    years: [
      { year: '2026', at: '/rebased-demo/2026' },
      { year: '2025', at: '/rebased-demo/2025' },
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

export const NoSuchPage: Story = {
  args: { year: undefined },
};

export const NoYearNamedNorHeld: Story = {
  args: { year: undefined, years: [] },
};
