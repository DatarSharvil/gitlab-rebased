import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import RebasedCard from './RebasedCard.vue';
import RebasedUserTitle from './RebasedUserTitle.vue';

interface Args {
  currentUser: string;
  title: string;
  instanceUrl: string;
}

const meta = {
  args: { currentUser: 'rebased-demo', title: 'Merge Requests', instanceUrl: 'https://gitlab.example.com' },
  render: (args) => ({ setup: () => () => h(RebasedCard, null, { title: () => h(RebasedUserTitle, { ...args }) }) }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
