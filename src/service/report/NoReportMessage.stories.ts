import type { Meta, StoryObj } from '@storybook/vue3-vite';
import NoReportMessage from './NoReportMessage.vue';

const meta = {
  component: NoReportMessage,
  args: { subject: 'rebased-demo', year: '2019', years: ['2026', '2025'] },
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
