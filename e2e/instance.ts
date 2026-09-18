/** The instance the smoke run's reports are of and its viewers sign in to. Held apart from the
 * server that plays it, because the Playwright configuration names the port and importing a module
 * that listens would start one in the process reading the configuration. */
export const INSTANCE_PORT = 4323;

export const instanceUrl = (port: number = INSTANCE_PORT): string => `http://localhost:${port}`;

export const AN_ACCOUNT = /^account-(\d+)-([a-z0-9-]+)$/;

export const accountToken = (id: number, username: string): string => `account-${id}-${username}`;

/** Not on any instance's API: nothing reports the requests of a document that has gone, and signing out navigates. */
export const REVOKED_PATH = '/-/revoked';
