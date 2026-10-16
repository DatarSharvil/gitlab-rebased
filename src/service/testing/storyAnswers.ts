import type { Answers } from '../../../.storybook/answering';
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
  { year: '2025', at: '/a-viewer/2025' },
  { year: '2024', at: '/a-viewer/2024' },
];

export const IN_AN_HOUR = new Date(Date.now() + 3_600_000).toISOString();

export const ASKING: Answers = { '/session': 'pending' };

export const SIGNED_OUT: Answers = { '/session': { status: 204 } };

export const SIGNED_IN: Answers = {
  'GET /session': { json: { viewer: A_VIEWER, expiresIn: 3600 } },
  '/session': { status: 204 },
};

export const holding = (years: readonly YearHeld[]): Answers => ({ '/years': { json: { years } } });

export const theQueue = (run: RunState): Answers => ({ '/runs': { json: run } });

export const refusing = (status: number, refused: string): Answers => ({ '/runs': { status, json: { refused } } });
