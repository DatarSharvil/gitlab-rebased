import type { Meta, StoryObj } from '@storybook/vue3';
import GitLabStarredProjectsNetwork from './GitLabStarredProjectsNetwork.vue';
import { ref } from 'vue';


const meta = {
  title: 'Graphs/GitLabStarredProjectsNetwork',
  component: GitLabStarredProjectsNetwork,
  tags: ['autodocs'],
  argTypes: {
    currentUser: { control: 'text' }
  },
  args: {
    currentUser: 'current_user'
  },
  decorators: [
    () => ({
      template: '<div class="p-8 bg-white dark:bg-gray-900"><story/></div>'
    })
  ]
} satisfies Meta<typeof GitLabStarredProjectsNetwork>;

export default meta;
type Story = StoryObj<typeof meta>;


export const Light: Story = {
  args: {
    currentUser: 'michaelangeloio'
  },
  decorators: [
    () => ({
      setup: () => {
        const darkMode = ref(false);
        return { darkMode };
      },
      template: `
        <div class="bg-white">
          <story />
        </div>
      `
    })
  ]
};


export const Dark: Story = {
  args: {
    currentUser: 'michaelangeloio'
  },
  decorators: [
    () => ({
      setup: () => {
        const darkMode = ref(true);
        return { darkMode };
      },
      template: `
        <div class="dark bg-gray-900">
          <story />
        </div>
      `
    })
  ]
}; 