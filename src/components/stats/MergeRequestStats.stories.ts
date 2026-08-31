import type { Meta, StoryObj } from '@storybook/vue3';
import { EVERY_CAPABILITY } from '../../shared/capabilities';
import { generateMockMergeRequest, generateMockPrivateMergeRequest } from '../graphs/testing/utils';
import MergeRequestStats from './MergeRequestStats.vue';

const publicMergeRequests = [
  generateMockMergeRequest('2024-03-15T10:00:00Z', 150, 50),
  generateMockMergeRequest('2024-03-14T15:30:00Z', 20, 15),
];

const privateMergeRequests = [generateMockPrivateMergeRequest('2024-03-13T09:00:00Z', 75, 30)];

const meta = {
  title: 'Stats/MergeRequestStats',
  component: MergeRequestStats,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    () => ({
      template: '<div class="bg-gray-100 dark:bg-gray-900 min-h-screen"><story/></div>',
    }),
  ],
} satisfies Meta<typeof MergeRequestStats>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    capabilities: EVERY_CAPABILITY,
    assignedMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests,
    },
    authoredMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests,
    },
    reviewedMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests,
    },
    currentUser: 'michaelangeloio',
    instanceUrl: 'https://gitlab.com',
  },
};

export const DarkMode: Story = {
  parameters: {
    backgrounds: { default: 'dark' },
    darkMode: true,
  },
  args: {
    ...Default.args,
  },
};

export const WithPrivateData: Story = {
  args: {
    ...Default.args,
    assignedMergeRequests: {
      privateMergeRequests,
      publicMergeRequests,
    },
  },
};
