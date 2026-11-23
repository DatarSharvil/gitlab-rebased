// PROTOTYPE, throwaway, on prototype/year-menu only: what the year menu prototype holds and what "the service" replies.
import type { Replies } from '../../../.storybook/replying';
import type { GatheredYear } from '~/shared/years';
import type { Viewer } from '../authorising/authorisation';
import type { RunState } from '../running/queue';

export const SUBJECT = 'rebased-demo';

export type Holding = 1 | 2 | 3;

export const HOLDINGS: Record<Holding, readonly GatheredYear[]> = {
  1: [{ year: '2025', gatheredAt: '2026-01-03T08:00:00.000Z' }],
  2: [
    { year: '2026', gatheredAt: '2026-09-01T14:00:00.000Z' },
    { year: '2025', gatheredAt: '2026-01-03T08:00:00.000Z' },
  ],
  3: [
    { year: '2027', gatheredAt: '2027-03-02T10:00:00.000Z' },
    { year: '2026', gatheredAt: '2027-01-02T09:00:00.000Z' },
    { year: '2025', gatheredAt: '2026-01-03T08:00:00.000Z' },
  ],
};

/** What the scene sets before the service index mounts, read by the replies below. */
export const theScene: { floor: boolean; held: Holding } = { floor: false, held: 2 };

const THE_SUBJECT: Viewer = {
  id: 7,
  username: SUBJECT,
  name: 'Rebased Demo',
  avatarUrl: null,
  webUrl: `https://gitlab.example.com/${SUBJECT}`,
  joinedAt: '2019-03-01T00:00:00Z',
};

// The 2025 floor, drawn by a join year: yearsToGather offers the same years either way.
const joinedAt = () => (theScene.floor ? '2025-01-01T00:00:00Z' : THE_SUBJECT.joinedAt);

const run = (state: RunState) => ({ json: state });

export const SERVICE_REPLIES: Replies = {
  'GET /session': () => ({ json: { viewer: { ...THE_SUBJECT, joinedAt: joinedAt() }, expiresIn: 3600 } }),
  '/session': { status: 204 },
  'GET /years': () => ({
    json: { years: HOLDINGS[theScene.held].map((held) => ({ ...held, at: `/${SUBJECT}/${held.year}` })) },
  }),
  'DELETE /years': { status: 204 },
  '/runs': [
    run({ state: 'queued', position: 1, of: 9 }),
    run({ state: 'running', sets: 3, of: 9 }),
    run({ state: 'running', sets: 6, of: 9 }),
    run({ state: 'running', sets: 9, of: 9 }),
    run({ state: 'stored', at: `/${SUBJECT}/2026`, of: 9 }),
  ],
};
