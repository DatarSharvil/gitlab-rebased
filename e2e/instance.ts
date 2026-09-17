/** The instance the smoke run's reports are of and its viewers sign in to. Held apart from the
 * server that plays it, because the Playwright configuration names the port and importing a module
 * that listens would start one in the process reading the configuration. */
export const INSTANCE_PORT = 4323;

export const instanceUrl = (port: number = INSTANCE_PORT): string => `http://localhost:${port}`;

/**
 * A token spells whose it is, so a spec can be whoever it needs to be by setting a cookie — and a
 * token that spells nobody belongs to nobody, which is what the sign-in spec's own stub issues.
 */
export const AN_ACCOUNT = /^account-(\d+)-([a-z0-9-]+)$/;

export const accountToken = (id: number, username: string): string => `account-${id}-${username}`;

/**
 * Which authorisations the instance has been handed back. On no instance's API, because this is the
 * one question a spec cannot ask the browser: signing out navigates the page, and the request
 * lifecycle of a document that has gone is not reported to anything watching that page.
 */
export const REVOKED_PATH = '/-/revoked';
