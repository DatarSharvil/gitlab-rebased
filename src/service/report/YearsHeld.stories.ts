import type { Meta, StoryObj } from '@storybook/vue3-vite';
import YearsHeld from './YearsHeld.vue';

const ON_SEP_1 = '2026-09-01T14:00:00.000Z';
const afterTheYear = (year: number) => `${year + 1}-01-03T08:00:00.000Z`;

const meta = {
  component: YearsHeld,
  args: {
    subject: 'rebased-demo',
    year: '2025',
    years: [
      { year: '2026', gatheredAt: ON_SEP_1 },
      { year: '2025', gatheredAt: afterTheYear(2025) },
      { year: '2024', gatheredAt: afterTheYear(2024) },
    ],
  },
} satisfies Meta<typeof YearsHeld>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const OnAPage: Story = {
  args: { page: 'dashboard' },
};

export const NoneCurrent: Story = {
  args: { year: undefined },
};

export const OnlyTheCurrentYear: Story = {
  args: { years: [{ year: '2025', gatheredAt: afterTheYear(2025) }] },
};

export const OnlyAYearSoFar: Story = {
  args: { year: '2026', years: [{ year: '2026', gatheredAt: ON_SEP_1 }] },
};
