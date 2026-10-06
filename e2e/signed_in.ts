import type { BrowserContext } from '@playwright/test';
import { openStore } from '~/service/serving/store';
import { SESSION } from '~/service/session/jar';
import { accountToken } from './instance';

export interface Account {
  readonly account: number;
  readonly username: string;
}

interface Session {
  readonly reference: string;
  readonly cookie: string;
}

export const aSession = async ({ account, username }: Account, lifetimeMs: number): Promise<Session> => {
  const store = openStore();
  const authorisation = { accessToken: accountToken(account, username), expiresAt: Date.now() + lifetimeMs };

  try {
    const reference = await store.open(authorisation);

    return { reference, cookie: `${SESSION}=${reference}` };
  } finally {
    await store.close();
  }
};

export const signedIn = async (context: BrowserContext, baseURL: string, who: Account, lifetimeMs: number) => {
  const session = await aSession(who, lifetimeMs);

  await context.addCookies([{ name: SESSION, value: session.reference, url: baseURL, httpOnly: true }]);
  return session;
};
