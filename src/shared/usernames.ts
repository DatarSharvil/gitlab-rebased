/** GitLab usernames resolve case-insensitively, so two spellings are one person. */
export const usernameKey = (name: string): string => name.toLowerCase();

export const sameUsername = (one: string, other: string): boolean => usernameKey(one) === usernameKey(other);
