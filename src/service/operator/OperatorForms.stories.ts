import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import type { GatherRun } from '../serving/store';
import OperatorForms from './OperatorForms.vue';
import type { Outcome } from './operating';

interface Args {
  outcome?: Outcome;
  recent?: { readonly runs: readonly GatherRun[]; readonly of: number };
  runsPath: string;
  recentPath: string;
  wipePath: string;
  usernamesField: string;
  yearsField: string;
  passwordField: string;
  mostRuns: number;
  mostRecent: number;
}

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
    sets: 1,
    graph: true,
  },
  {
    id: 'run-1',
    username: 'another-subject',
    year: '2025',
    instanceUrl: 'https://gitlab.example.com',
    startedAt: '2026-10-16T04:51:02.771Z',
    endedAt: '2026-10-16T04:51:09.310Z',
    sets: 2,
    failure: 'GitLab answered 429: too many requests.\nThe run stopped after two sets.',
  },
];

const meta = {
  args: {
    runsPath: '/operator/runs',
    recentPath: '/operator',
    wipePath: '/operator/wipe',
    usernamesField: 'usernames',
    yearsField: 'years',
    passwordField: 'password',
    mostRuns: 1000,
    mostRecent: 100,
  },
  render: (args) => ({
    setup: () => () => h('div', { class: 'gl-w-full gl-max-w-62 gl-space-y-6' }, [h(OperatorForms, { ...args })]),
  }),
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const RecentRuns: Story = {
  args: { recent: { runs: RUNS, of: 8 } },
};

export const EmptyStore: Story = {
  args: { recent: { runs: [], of: 8 } },
};

export const Refused: Story = {
  args: { outcome: { refused: 'That is not the password.' } },
};

export const Wiped: Story = {
  args: { outcome: { wiped: { reports: 12, gathers: 30, runSets: 240, sessions: 4 }, dropped: 2 } },
};

export const Queued: Story = {
  args: { outcome: { asked: 6, queued: 4, cooling: 2 } },
};
