import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import NoReportMessage from './NoReportMessage.vue';

interface Args {
  subject: string;
  year?: string;
  years: string[];
}

const meta = {
  args: { subject: 'rebased-demo', year: '2019', years: ['2026', '2025'] },
  render: (args) => ({
    setup: () => () =>
      h('div', { class: 'gl-text-center gl-text-base gl-leading-20 gl-text-default' }, [
        h(NoReportMessage, { ...args }),
      ]),
  }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NoOtherYears: Story = {
  args: { years: [] },
};

export const NoYearNamed: Story = {
  args: { year: undefined },
};
