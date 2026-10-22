import type { ETLConfig } from '../config';

export interface GitLabEvent {
  id: number;
  project_id: number | null;
  action_name: string;
  target_type: string | null;
  target_id: number | null;
  created_at: string;
  note?: {
    noteable_type: string | null;
    noteable_id: number | null;
    confidential?: boolean | null;
    internal?: boolean | null;
  } | null;
}

const A_DAY = 86_400_000;

export interface Days {
  readonly from: number;
  readonly to: number;
}

// Newest first, the order the Events API answers in.
export const monthsOf = (year: number): Days[] =>
  Array.from({ length: 12 }, (_, at) => ({
    from: Date.UTC(year, 11 - at, 1) / A_DAY,
    to: Date.UTC(year, 12 - at, 1) / A_DAY,
  }));

const dated = (day: number): string => new Date(day * A_DAY).toISOString().slice(0, 10);

// The Events API's `after` and `before` each exclude the day they name (gitlab.com, 2026-10-20).
export const eventsUrl = ({ instanceUrl, username }: ETLConfig, from: number, to: number): string =>
  `${instanceUrl}/api/v4/users/${encodeURIComponent(username)}/events?after=${dated(from - 1)}&before=${dated(to)}&per_page=100`;
