import type { StoryContext } from '@storybook/vue3-vite';
import type { Replies, Reply } from '../../../.storybook/replying';
import type { Application, Viewer } from '../authorising/authorisation';
import type { RunState } from '../running/queue';
import type { YearHeld } from '../serving/yourYears';

export const AN_APPLICATION: Application = { instanceUrl: 'https://gitlab.example.com', clientId: 'a-client-id' };

export const A_VIEWER: Viewer = {
  id: 1,
  username: 'a-viewer',
  name: 'A Viewer',
  avatarUrl: null,
  webUrl: 'https://gitlab.example.com/a-viewer',
  joinedAt: '2019-03-01T00:00:00Z',
};

export const YEARS: YearHeld[] = [
  { year: '2025', at: '/a-viewer/2025', gatheredAt: '2025-09-01T14:00:00.000Z' },
  { year: '2024', at: '/a-viewer/2024', gatheredAt: '2025-01-03T08:00:00.000Z' },
];

export const IN_AN_HOUR = new Date(Date.now() + 3_600_000).toISOString();

export const ASKING: Replies = { '/session': 'pending' };

export const SIGNED_OUT: Replies = { '/session': { status: 204 } };

export const SIGNED_IN: Replies = {
  'GET /session': { json: { viewer: A_VIEWER, expiresIn: 3600 } },
  '/session': { status: 204 },
};

export const holding = (years: readonly YearHeld[]): Replies => ({ '/years': { json: { years } } });

export const theQueue = (run: RunState): Replies => ({ '/runs': { json: run } });

export const A_WHOLE_RUN_IN_TURNS: readonly RunState[] = [
  ...[3, 3, 2, 2, 1, 1].map((position): RunState => ({ state: 'queued', position, of: 9 })),
  ...[0, 1, 1, 2, 3, 3, 4].map((sets): RunState => ({ state: 'running', sets, of: 9 })),
  ...Array.from({ length: 5 }, (): RunState => ({ state: 'waiting', until: IN_AN_HOUR, sets: 4, of: 9 })),
  ...[5, 6, 6, 7, 8, 8, 9].map((sets): RunState => ({ state: 'running', sets, of: 9 })),
  { state: 'stored', at: `/${A_VIEWER.username}/2026`, of: 9 },
];

export const A_WHOLE_RUN: Replies = { '/runs': A_WHOLE_RUN_IN_TURNS.map((run): Reply => ({ json: run })) };

export const refusing = (status: number, refused: string): Replies => ({ '/runs': { status, json: { refused } } });

export const askedForAGather = async ({ canvas, userEvent }: StoryContext): Promise<void> => {
  await userEvent.click(await canvas.findByRole('button', { name: /^Gather my \d{4}$/ }));
};
