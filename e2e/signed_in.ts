import type { BrowserContext } from '@playwright/test';
import { databaseUrl, openStore } from '~/service/serving/store';
import { SESSION } from '~/service/session/jar';
import { sealedUnder } from '~/service/testing/sealingDouble';
import { accountToken } from './instance';

export const THE_SESSION_KEY = Buffer.alloc(32, 'a-smoke-run').toString('base64');

export interface Account {
  readonly account: number;
  readonly username: string;
}

interface Session {
  readonly reference: string;
  readonly cookie: string;
}

export const aSession = async ({ account, username }: Account, lifetimeMs: number): Promise<Session> => {
  const store = openStore(databaseUrl(), sealedUnder(THE_SESSION_KEY));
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
