import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import YearsHeld from './YearsHeld.vue';

interface Args {
  subject: string;
  year?: string;
  years: string[];
  page?: string;
}

const meta = {
  args: { subject: 'rebased-demo', year: '2025', years: ['2026', '2025', '2024'] },
  render: (args) => ({ setup: () => () => h(YearsHeld, { ...args }) }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const OnAPage: Story = {
  args: { page: 'stats' },
};

export const NoneCurrent: Story = {
  args: { year: undefined },
};

export const OnlyTheCurrentYear: Story = {
  args: { years: ['2025'] },
};
