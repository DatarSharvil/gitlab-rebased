/**
 * The spelling two usernames are the same under. GitLab usernames resolve case-insensitively, so
 * two spellings are one person: a token belongs to the subject it is spelled differently from, and
 * a URL asks for them. Which spelling is the account's own is `user_info.username`, which comes
 * straight from the API.
 */
export const usernameKey = (name: string): string => name.toLowerCase();

export const sameUsername = (one: string, other: string): boolean => usernameKey(one) === usernameKey(other);
