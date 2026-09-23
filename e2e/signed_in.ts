import type { BrowserContext, Page } from '@playwright/test';
import type { Authorisation } from '~/service/authorising/authorisation';
import { HELD } from '~/service/authorising/browser';
import { openStore } from '~/service/serving/store';
import { SESSION } from '~/service/session/jar';
import { accountToken } from './instance';

export interface Account {
  readonly account: number;
  readonly username: string;
}

export interface Session {
  readonly reference: string;
  readonly authorisation: Authorisation;
  readonly cookie: string;
}

export const aSession = async ({ account, username }: Account, lifetimeMs: number): Promise<Session> => {
  const store = openStore();
  const authorisation = { accessToken: accountToken(account, username), expiresAt: Date.now() + lifetimeMs };

  try {
    const reference = await store.open(authorisation);

    return { reference, authorisation, cookie: `${SESSION}=${reference}` };
  } finally {
    await store.close();
  }
};

export const signedIn = async (context: BrowserContext, baseURL: string, who: Account, lifetimeMs: number) => {
  const session = await aSession(who, lifetimeMs);

  await context.addCookies([{ name: SESSION, value: session.reference, url: baseURL, httpOnly: true }]);
  await context.addInitScript(
    ([key, held]) => {
      if (sessionStorage.getItem(key) === null) sessionStorage.setItem(key, held);
    },
    [HELD, JSON.stringify(session.authorisation)],
  );
  return session;
};

export const heldInTheTab = (page: Page, authorisation: Authorisation): Promise<void> =>
  page.evaluate(([key, held]) => sessionStorage.setItem(key, held), [HELD, JSON.stringify(authorisation)]);
