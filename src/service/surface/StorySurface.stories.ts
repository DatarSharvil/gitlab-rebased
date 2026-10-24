import type { Meta, StoryObj } from '@storybook/vue3-vite';
import StorySurface from './StorySurface.vue';

const meta = {
  component: StorySurface,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof StorySurface>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
