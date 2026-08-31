import type { Meta, StoryObj } from '@storybook/vue3';
import { EVERY_CAPABILITY, NO_CAPABILITY } from '../../shared/capabilities';
import {
  generateMockEpic,
  generateMockIssue,
  generateMockPrivateEpic,
  generateMockPrivateIssue,
} from '../graphs/testing/utils';
import IssueEpicStats from './IssueEpicStats.vue';

const meta = {
  title: 'Stats/IssueEpicStats',
  component: IssueEpicStats,
  tags: ['autodocs'],
  args: {
    selectedType: 'authored',
    selectedItemType: 'issues',
    includePrivate: false,
    filterType: 'month',
  },
  argTypes: {
    selectedType: {
      control: 'select',
      options: ['authored', 'assigned'],
      description: 'The type of items to display',
    },
    selectedItemType: {
      control: 'select',
      options: ['issues', 'epics'],
      description: 'Whether to show issues or epics',
    },
    includePrivate: {
      control: 'boolean',
      description: 'Whether to include private items',
    },
    filterType: {
      control: 'select',
      options: ['month', 'milestone'],
      description: 'The type of filter to apply',
    },
  },
} satisfies Meta<typeof IssueEpicStats>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    issues: {
      privateIssues: [generateMockPrivateIssue('2024-01-04')],
      publicIssues: [generateMockIssue('2024-01-01'), generateMockIssue('2024-01-02'), generateMockIssue('2024-01-03')],
    },
    epics: {
      privateEpics: [generateMockPrivateEpic('2024-01-04', 1, 0)],
      publicEpics: [
        generateMockEpic('2024-01-01', 1, 0),
        generateMockEpic('2024-01-02', 1, 0),
        generateMockEpic('2024-01-03', 1, 0),
      ],
    },
    instanceUrl: 'https://gitlab.com',
    currentUser: 'michaelangeloio',
    capabilities: EVERY_CAPABILITY,
  },
};

export const WithEpics: Story = {
  args: {
    selectedItemType: 'epics',
    ...Default.args,
  },
};

export const WithPrivateItems: Story = {
  args: {
    includePrivate: true,
    ...Default.args,
  },
};

export const FilteredByWeight: Story = {
  args: {
    filterType: 'milestone',
    ...Default.args,
  },
};

// An instance that answers for none of it. The epic panel and both figures say so rather than
// counting to zero; there is no fixture-driven build that renders this.
export const WithoutInstanceCapabilities: Story = {
  args: {
    ...Default.args,
    capabilities: NO_CAPABILITY,
  },
};

export const WithoutInstanceCapabilitiesShowingEpics: Story = {
  args: {
    ...Default.args,
    selectedItemType: 'epics',
    capabilities: NO_CAPABILITY,
  },
};
