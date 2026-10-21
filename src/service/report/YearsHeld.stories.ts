import type { Meta, StoryObj } from '@storybook/vue3-vite';
import YearsHeld from './YearsHeld.vue';

const meta = {
  component: YearsHeld,
  args: { subject: 'rebased-demo', year: '2025', years: ['2026', '2025', '2024'] },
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
  args: { years: ['2025'] },
};
