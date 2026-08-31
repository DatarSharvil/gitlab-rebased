import type { Meta, StoryObj } from '@storybook/vue3';
import { EVERY_CAPABILITY } from '../../shared/capabilities';
import GitLabCodeImpactTimeline from './GitLabCodeImpactTimeline.vue';
import { generateMockMergeRequest } from './testing/utils';

const meta = {
  title: 'Graphs/GitLabCodeImpactTimeline',
  component: GitLabCodeImpactTimeline,
  tags: ['autodocs'],
  argTypes: {
    authoredMergeRequests: { control: 'object' },
    reviewedMergeRequests: { control: 'object' },
    assignedMergeRequests: { control: 'object' },
  },
} satisfies Meta<typeof GitLabCodeImpactTimeline>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DailyActivity: Story = {
  args: {
    capabilities: EVERY_CAPABILITY,
    authoredMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests: [
        generateMockMergeRequest('2024-01-01T00:00:00Z', 100, 50),
        generateMockMergeRequest('2024-01-02T00:00:00Z', 200, 30),
        generateMockMergeRequest('2024-01-03T00:00:00Z', 150, 80),
        generateMockMergeRequest('2024-01-04T00:00:00Z', 300, 100),
        generateMockMergeRequest('2024-01-05T00:00:00Z', 120, 60),
      ],
    },
    reviewedMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests: [],
    },
    assignedMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests: [],
    },
  },
};

export const HighActivity: Story = {
  args: {
    capabilities: EVERY_CAPABILITY,
    authoredMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests: [
        generateMockMergeRequest('2024-01-01T00:00:00Z', 500, 200),
        generateMockMergeRequest('2024-01-01T00:00:00Z', 300, 150),
        generateMockMergeRequest('2024-01-02T00:00:00Z', 800, 400),
        generateMockMergeRequest('2024-01-02T00:00:00Z', 600, 300),
        generateMockMergeRequest('2024-01-03T00:00:00Z', 1000, 500),
      ],
    },
    reviewedMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests: [],
    },
    assignedMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests: [],
    },
  },
};

export const WithMilestones: Story = {
  args: {
    capabilities: EVERY_CAPABILITY,
    authoredMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests: [
        generateMockMergeRequest('2024-01-01T00:00:00Z', 300, 100, '1.0'),
        generateMockMergeRequest('2024-01-02T00:00:00Z', 200, 80, '1.0'),
        generateMockMergeRequest('2024-01-03T00:00:00Z', 500, 200, '2.0'),
        generateMockMergeRequest('2024-01-04T00:00:00Z', 400, 150, '2.0'),
        generateMockMergeRequest('2024-01-05T00:00:00Z', 800, 300, '3.0'),
        generateMockMergeRequest('2024-01-06T00:00:00Z', 100, 50), // No milestone
      ],
    },
    reviewedMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests: [],
    },
    assignedMergeRequests: {
      privateMergeRequests: [],
      publicMergeRequests: [],
    },
  },
};
