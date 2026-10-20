import { LIFETIME_SECONDS } from '../src/service/testing/authorisationDouble';

/** The instance the smoke run's reports are of and its viewers sign in to. Held apart from the
 * server that plays it, because the Playwright configuration names the port and importing a module
 * that listens would start one in the process reading the configuration. */
export const INSTANCE_PORT = 4323;

export const instanceUrl = (): string => `http://localhost:${INSTANCE_PORT}`;

export const THE_APPLICATION = 'a-smoke-run';

export interface Token {
  readonly account: number;
  readonly username: string;
  readonly secondsLeft: number;
}

const A_TOKEN = /^account-(\d+)-([a-z0-9-]+)(?:\.(\d+)s)?$/;

export const accountToken = (
  id: number,
  username: string,
  { secondsLeft }: { readonly secondsLeft?: number } = {},
): string => `account-${id}-${username}${secondsLeft === undefined ? '' : `.${secondsLeft}s`}`;

export const SERVICE_ACCOUNT_TOKEN = accountToken(9_000_001, 'rebased-service-account');

export const SERVICE_ACCOUNT_PER_MINUTE = '10000';

export const tokenIn = (presented: string): Token | undefined => {
  const [, account, username, secondsLeft] = A_TOKEN.exec(presented) ?? [];

  if (account === undefined || username === undefined) return undefined;
  return {
    account: Number(account),
    username,
    secondsLeft: secondsLeft === undefined ? LIFETIME_SECONDS : Number(secondsLeft),
  };
};

/** Not on any instance's API: nothing reports the requests of a document that has gone, and signing out navigates. */
export const REVOKED_PATH = '/-/revoked';
