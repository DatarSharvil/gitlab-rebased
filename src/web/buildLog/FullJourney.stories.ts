import type { Meta, StoryObj } from '@storybook/vue3-vite';
import FullJourney from './FullJourney.vue';
import type { Step } from './journey';

const meta = {
  title: 'Full journey',
  component: FullJourney,
  args: { start: 'sign-in', treatment: 'new' },
  argTypes: { start: { control: 'inline-radio', options: ['sign-in', 'gather', 'story', 'dashboard'] } },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<{ start?: Step; treatment: 'new' }>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SignInToDashboard: Story = {};

export const FromTheGather: Story = { args: { start: 'gather' } };

export const FromTheStory: Story = { args: { start: 'story' } };

export const FromTheDashboard: Story = { args: { start: 'dashboard' } };
