/**
 * Whether a username names a person, asked here and nowhere else.
 *
 * Four islands and the story each answered it for themselves, three of them more narrowly than the
 * fourth, so one page counted a deleted author and the per-project bots among the reader's
 * collaborators while another did not. The widest of those rules is the one kept here.
 *
 * It governs who is counted, not which records are read: a merge request a bot opened is still one
 * the reader reviewed.
 */

/** Usernames GitLab writes for something other than a person, or that the CLI writes in place of one. */
const NOT_A_PERSON = new Set(['gitlab-bot', 'ghost1', 'unknown']);

/** A project's own bot account, `project_1234_bot` and the `_bot2` that replaces it. */
const PROJECT_BOT = /project_\d+_bot/;

export const isPerson = (username: string): boolean => !NOT_A_PERSON.has(username) && !PROJECT_BOT.test(username);

/** Whether a username names somebody the reader worked with, who is anybody but the reader. */
export const isCollaborator = (username: string, reader: string): boolean => username !== reader && isPerson(username);
