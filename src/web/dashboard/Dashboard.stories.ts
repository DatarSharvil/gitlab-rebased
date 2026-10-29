import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { DashboardHead } from '../testing/dashboardHead';

const meta = {
  title: 'Dashboard',
  globals: { theme: 'dark' },
  parameters: { layout: 'fullscreen' },
  render: () => ({ setup: () => DashboardHead }),
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const InDarkMode: Story = {};
