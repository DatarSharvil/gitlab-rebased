const NOT_A_PERSON = new Set(['gitlab-bot', 'ghost1', 'unknown']);

// A project's own bot account, `project_1234_bot` and the `_bot2` that replaces it.
const PROJECT_BOT = /project_\d+_bot/;

// Who is counted, not which records are read: a merge request a bot opened is still one the reader reviewed.
export const isPerson = (username: string): boolean => !NOT_A_PERSON.has(username) && !PROJECT_BOT.test(username);

export const isCollaborator = (username: string, reader: string): boolean => username !== reader && isPerson(username);
