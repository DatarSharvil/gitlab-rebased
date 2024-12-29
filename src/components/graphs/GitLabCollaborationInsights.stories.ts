import type { Meta, StoryObj } from '@storybook/vue3';
import GitLabCollaborationInsights from './GitLabCollaborationInsights.vue';

const meta = {
  title: 'Graphs/GitLabCollaborationInsights',
  component: GitLabCollaborationInsights,
  tags: ['autodocs'],
  argTypes: {
    currentUser: {
      control: 'text',
      description: 'The username of the current user',
    },
  },
} satisfies Meta<typeof GitLabCollaborationInsights>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    currentUser: 'michaelangeloio',
  },
};

export const WithDifferentUser: Story = {
  args: {
    currentUser: 'different_user',
  },
}; 