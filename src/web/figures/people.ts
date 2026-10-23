const NOT_A_PERSON = new Set(['gitlab-bot', 'ghost1', 'unknown']);

const PROJECT_BOT = /project_\d+_bot/;

/** GitLab's own bots, such as `GitLabDuo` and `gitlab-dependency-update-bot`, in any case as GitLab matches names. */
const GITLAB_BOT = /^gitlabduo$|-bot$/i;

export const isPerson = (username: string): boolean =>
  !NOT_A_PERSON.has(username) && !PROJECT_BOT.test(username) && !GITLAB_BOT.test(username);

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
