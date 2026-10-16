import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { Application } from '../authorising/authorisation';
import { AN_APPLICATION } from '../testing/storyAnswers';
import AuthorisingViewer from './AuthorisingViewer.vue';

interface Args {
  application: Application;
}

const meta = {
  args: { application: AN_APPLICATION },
  render: (args) => ({ setup: () => () => h(AuthorisingViewer, { ...args }) }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
