import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { AN_APPLICATION } from '../testing/stories';
import AuthorisingViewer from './AuthorisingViewer.vue';

const meta = {
  component: AuthorisingViewer,
  args: { application: AN_APPLICATION },
} satisfies Meta<typeof AuthorisingViewer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
