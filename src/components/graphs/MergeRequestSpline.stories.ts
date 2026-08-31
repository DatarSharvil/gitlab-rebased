import type { Meta, StoryObj } from '@storybook/vue3';
import type { z } from 'zod';
import assignedMergeRequests from '../../../tmp/assigned_merge_requests.json';
import authoredMergeRequests from '../../../tmp/authored_merge_requests.json';
import reviewedMergeRequests from '../../../tmp/reviewed_merge_requests.json';
import type { mergeRequestsSchema } from '../../node/merge_request/merge_request_etl';
import { EVERY_CAPABILITY } from '../../shared/capabilities';
import MergeRequestSpline from './MergeRequestSpline.vue';

const meta = {
  title: 'Graphs/MergeRequestSpline',
  component: MergeRequestSpline,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    () => ({
      template: '<div class="bg-gray-100 dark:bg-gray-900 min-h-screen"><story/></div>',
    }),
  ],
} satisfies Meta<typeof MergeRequestSpline>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    capabilities: EVERY_CAPABILITY,
    instanceUrl: 'https://gitlab.com',
    assignedMRs: assignedMergeRequests as z.infer<typeof mergeRequestsSchema>,
    authoredMRs: authoredMergeRequests as z.infer<typeof mergeRequestsSchema>,
    reviewedMRs: reviewedMergeRequests as z.infer<typeof mergeRequestsSchema>,
  },
};

export const DarkMode: Story = {
  parameters: {
    backgrounds: { default: 'dark' },
    darkMode: true,
  },
  args: {
    capabilities: EVERY_CAPABILITY,
    instanceUrl: 'https://gitlab.com',
    assignedMRs: assignedMergeRequests as z.infer<typeof mergeRequestsSchema>,
    authoredMRs: authoredMergeRequests as z.infer<typeof mergeRequestsSchema>,
    reviewedMRs: reviewedMergeRequests as z.infer<typeof mergeRequestsSchema>,
  },
};

export const RealData: Story = {
  args: {
    capabilities: EVERY_CAPABILITY,
    instanceUrl: 'https://gitlab.com',
    assignedMRs: assignedMergeRequests as z.infer<typeof mergeRequestsSchema>,
    authoredMRs: authoredMergeRequests as z.infer<typeof mergeRequestsSchema>,
    reviewedMRs: reviewedMergeRequests as z.infer<typeof mergeRequestsSchema>,
  },
};
