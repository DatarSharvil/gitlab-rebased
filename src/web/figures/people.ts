const NOT_A_PERSON = new Set(['gitlab-bot', 'ghost1', 'unknown']);

/** The bots GitLab makes for project and group access tokens, `project_<id>_bot…` and `group_<id>_bot…`. */
const TOKEN_BOT = /(?:project|group)_\d+_bot/;

/** GitLab's default service account usernames, `service_account_…` and `service_account_group_<id>_…`. */
const SERVICE_ACCOUNT = /^service_account_/;

/** GitLab's own bots, such as `gitlab-dependency-update-bot`, in any case as GitLab matches names. */
const GITLAB_BOT = /-bot$/i;

/** GitLab Duo's account, `GitLabDuo`, in any case as GitLab matches names. */
const DUO = /^gitlabduo$/i;

export const isDuo = (username: string): boolean => DUO.test(username);

export const isPerson = (username: string): boolean =>
  !NOT_A_PERSON.has(username) &&
  !TOKEN_BOT.test(username) &&
  !SERVICE_ACCOUNT.test(username) &&
  !GITLAB_BOT.test(username) &&
  !isDuo(username);

export const isCollaborator = (username: string, reader: string): boolean => username !== reader && isPerson(username);

interface Ranked<Item> {
  username: string;
  count: number;
  items: Item[];
}

export const rankPeople = <Item>(
  credits: Iterable<{ username: string; count: number; item: Item }>,
): Ranked<Item>[] => {
  const people = new Map<string, Ranked<Item>>();
  for (const { username, count, item } of credits) {
    const person = people.get(username) ?? { username, count: 0, items: [] };
    person.count += count;
    person.items.push(item);
    people.set(username, person);
  }
  return [...people.values()].sort((a, b) => b.count - a.count);
};
