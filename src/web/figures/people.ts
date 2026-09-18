const NOT_A_PERSON = new Set(['gitlab-bot', 'ghost1', 'unknown']);

const PROJECT_BOT = /project_\d+_bot/;

export const isPerson = (username: string): boolean => !NOT_A_PERSON.has(username) && !PROJECT_BOT.test(username);

export const isCollaborator = (username: string, reader: string): boolean => username !== reader && isPerson(username);
