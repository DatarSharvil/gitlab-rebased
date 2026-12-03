import type { ETLConfig } from '../config';
import { dayAt } from '../run/batching';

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

const dated = (day: number): string => dayAt(day).toISOString().slice(0, 10);

// The Events API's `after` and `before` each exclude the day they name (gitlab.com, 2026-10-20).
export const eventsUrl = ({ instanceUrl, username }: ETLConfig, from: number, to: number): string =>
  `${instanceUrl}/api/v4/users/${encodeURIComponent(username).replaceAll('.', '%2E')}/events?after=${dated(from - 1)}&before=${dated(to)}&per_page=100`;
