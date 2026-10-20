export interface GitLabEvent {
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

// The Events API's `after` and `before` each exclude the day they name (gitlab.com, 2026-10-20).
export const eventsUrl = (instanceUrl: string, username: string, year: number): string =>
  `${instanceUrl}/api/v4/users/${encodeURIComponent(username)}/events?after=${year - 1}-12-31&before=${year + 1}-01-01&per_page=100`;
