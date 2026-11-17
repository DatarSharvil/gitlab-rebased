import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { GatherRun } from '../serving/store';
import OperatorForms from './OperatorForms.vue';

const RUNS: GatherRun[] = [
  {
    id: 'run-3',
    username: 'rebased-demo',
    year: '2026',
    instanceUrl: 'https://gitlab.example.com',
    startedAt: '2026-10-16T05:05:39.453Z',
    sets: 3,
  },
  {
    id: 'run-2',
    username: 'rebased-demo',
    year: '2025',
    instanceUrl: 'https://gitlab.example.com',
    startedAt: '2026-10-16T04:58:12.004Z',
    endedAt: '2026-10-16T04:58:40.186Z',
    sets: 8,
  },
  {
    id: 'run-1',
    username: 'another-subject',
    year: '2025',
    instanceUrl: 'https://gitlab.example.com',
    startedAt: '2026-10-16T04:51:02.771Z',
    endedAt: '2026-10-16T04:51:09.310Z',
    sets: 2,
    failure: 'rate limit',
  },
];

const meta = {
  component: OperatorForms,
  args: {
    recent: { runs: RUNS, of: 8 },
    runsPath: '/operator/runs',
    wipePath: '/operator/wipe',
    usernamesField: 'usernames',
    yearsField: 'years',
    mostRuns: 1000,
    mostRecent: 100,
  },
  decorators: [() => ({ template: '<div class="gl-w-full gl-max-w-62 gl-space-y-6"><story /></div>' })],
} satisfies Meta<typeof OperatorForms>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const EmptyStore: Story = {
  args: { recent: { runs: [], of: 8 } },
};

export const Refused: Story = {
  args: { outcome: { refused: 'Name each year as four digits, up to this one.' } },
};

export const Queued: Story = {
  args: { outcome: { asked: 6, queued: 4, cooling: 2 } },
};
