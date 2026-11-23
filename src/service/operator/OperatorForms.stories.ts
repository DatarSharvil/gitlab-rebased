import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { GatherRun } from '../serving/store';
import OperatorForms from './OperatorForms.vue';
import type { Chunk } from './teamBatch';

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

const chunk = (at: number, counts: Omit<Chunk, 'chunk' | 'people'>): Chunk => ({
  chunk: at,
  people: counts.stored + counts.going + counts.stopped + counts.notRun,
  ...counts,
});

const CHUNKS: Chunk[] = [
  chunk(1, { stored: 268, going: 0, stopped: 0, notRun: 0, state: 'done' }),
  chunk(2, { stored: 262, going: 0, stopped: 7, notRun: 0, state: 'stopped' }),
  chunk(3, { stored: 41, going: 229, stopped: 1, notRun: 0, state: 'running' }),
  ...[4, 5, 6, 7, 8, 9, 10].map((at) =>
    chunk(at, { stored: 0, going: 0, stopped: 0, notRun: 265 + at, state: 'not run' }),
  ),
];

const meta = {
  component: OperatorForms,
  args: {
    recent: { runs: RUNS, of: 8 },
    batch: { chunks: CHUNKS },
    runsPath: '/operator/runs',
    wipePath: '/operator/wipe',
    teamPath: '/operator/team',
    usernamesField: 'usernames',
    yearsField: 'years',
    chunkField: 'chunk',
    actionField: 'action',
    mostRuns: 1000,
    mostRecent: 100,
    batchYear: 2026,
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
  args: { outcome: { refused: 'Name each year as four digits, from 2025 up to this one.' } },
};

export const Queued: Story = {
  args: { outcome: { asked: 6, queued: 4, cooling: 2 } },
};

export const TeamUnread: Story = {
  args: { batch: { unread: 'team.yml names 12 usernames, fewer than 2000.', why: 'too few' } },
};

export const ChunkRun: Story = {
  args: { outcome: { chunkRun: 4, queued: 269 } },
};

export const ChunkStopped: Story = {
  args: { outcome: { chunkStopped: 3, calledOff: 186 } },
};
