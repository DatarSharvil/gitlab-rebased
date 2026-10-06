import type { BrowserContext, Page } from '@playwright/test';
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

export const sentHere = async (context: BrowserContext, baseURL: string): Promise<string[]> => {
  const sent: string[] = [];

  await context.route(`${baseURL}/**`, async (route) => {
    const request = route.request();

    sent.push(JSON.stringify([request.url(), await request.allHeaders(), request.postData()]));
    await route.fallback();
  });
  return sent;
};

export const grantedToGather = async (page: Page, grant: string): Promise<void> => {
  await page.route(/\/oauth\/authorize\?/, (route) => {
    const asked = new URL(route.request().url());
    const back = new URL(asked.searchParams.get('redirect_uri') ?? '');

    back.search = new URLSearchParams({ code: 'a-code', state: asked.searchParams.get('state') ?? '' }).toString();
    return route.fulfill({ status: 302, headers: { location: back.href } });
  });
  await page.route(/\/oauth\/token$/, (route) =>
    route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { access_token: grant, expires_in: 3600 } }),
  );
};
