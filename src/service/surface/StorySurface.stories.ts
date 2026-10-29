import type { Meta, StoryObj } from '@storybook/vue3-vite';
import StorySurface from './StorySurface.vue';
import { TREATMENT_ARG } from './treatment';

const meta = {
  component: StorySurface,
  args: { treatment: 'today' },
  argTypes: TREATMENT_ARG,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof StorySurface>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
