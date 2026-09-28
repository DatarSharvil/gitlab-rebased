import type { APIRequestContext, Page } from '@playwright/test';
import { GRANT, RETURN_PATH } from '~/service/authorising/authorisation';
import { SESSION_PATH } from '~/service/authorising/session';
import { openStore } from '~/service/serving/store';
import { SESSION } from '~/service/session/jar';
import { LIFETIME_SECONDS } from '~/service/testing/authorisationDouble';
import { expect, test } from './forwarded';
import { accountToken, type Issued, instanceUrl, REVOKED_PATH } from './instance';

const servedPage = async (): Promise<string> => {
  const store = openStore();

  try {
    const [held] = await store.list();

    if (held === undefined) throw new Error('the store holds no report — run `pnpm store:seed` first');
    return `/${held.username}/${held.year}`;
  } finally {
    await store.close();
  }
};

/** Nobody the store holds a report for, so the page cannot be read as naming its own subject. */
const A_VIEWER = { id: 7, username: 'a-signed-in-viewer' };

const THE_TOKEN = accountToken(A_VIEWER.id, A_VIEWER.username);

const AUTHORIZE = /\/oauth\/authorize\?/;
const TOKEN = /\/oauth\/token$/;

interface Stub {
  /** What the browser asked the authorisation endpoint for, for the test that is about the request. */
  asked: URL | undefined;
}

const CORS = { 'access-control-allow-origin': '*' };

interface Answering {
  readonly lifetime?: number;
  readonly refuses?: string;
  readonly as?: string;
}

const anInstance = async (page: Page, over: Answering = {}): Promise<Stub> => {
  const stub: Stub = { asked: undefined };

  await page.route(AUTHORIZE, async (route) => {
    const asked = new URL(route.request().url());
    const back = new URL(asked.searchParams.get('redirect_uri') ?? '');

    stub.asked = asked;
    back.search = new URLSearchParams(
      over.refuses === undefined
        ? { code: 'an-authorisation-code', state: asked.searchParams.get('state') ?? '' }
        : { error: over.refuses, state: asked.searchParams.get('state') ?? '' },
    ).toString();
    await route.fulfill({ status: 302, headers: { location: back.href } });
  });

  await page.route(TOKEN, (route) =>
    route.fulfill({
      headers: CORS,
      json: {
        access_token: over.as ?? THE_TOKEN,
        token_type: 'Bearer',
        expires_in: over.lifetime ?? LIFETIME_SECONDS,
        // GitLab answers with one whether or not anyone asked. Nothing here may keep it.
        refresh_token: 'a-refresh-token',
        scope: GRANT,
      },
    }),
  );

  return stub;
};

const revoked = async (request: APIRequestContext): Promise<string[]> =>
  (await (await request.get(`${instanceUrl()}${REVOKED_PATH}`)).json()).revoked;

const signInButton = (page: Page) => page.getByRole('button', { name: 'Sign in with GitLab' });
const signOutButton = (page: Page) => page.getByRole('button', { name: 'Sign out' });
const viewerMenu = (page: Page) => page.getByRole('button', { name: `Signed in as @${A_VIEWER.username}` });

const signOutOfReport = async (page: Page): Promise<void> => {
  await viewerMenu(page).click();
  await signOutButton(page).click();
};

test.describe('signing in with GitLab', () => {
  test('is offered on the landing page, as a button and nothing describing it', async ({ page }) => {
    await page.goto('/');

    await expect(signInButton(page)).toBeVisible();
    await expect(page.getByText(GRANT, { exact: false })).toBeHidden();
  });

  test('is offered on a served report the same way', async ({ page }) => {
    await page.goto(await servedPage());

    await expect(signInButton(page)).toBeVisible();
    await expect(page.getByText(GRANT, { exact: false })).toBeHidden();
  });

  test('asks the instance for an authorisation code, proved by a challenge and for one scope', async ({ page }) => {
    const instance = await anInstance(page);

    await page.goto(await servedPage());
    await signInButton(page).click();
    await expect(viewerMenu(page)).toBeVisible();

    const asked = instance.asked?.searchParams;

    expect(asked?.get('response_type')).toBe('code');
    expect(asked?.get('code_challenge_method')).toBe('S256');
    expect(asked?.get('code_challenge')).toBeTruthy();
    expect(asked?.get('scope')).toBe(GRANT);
    expect(asked?.get('state')).toBeTruthy();
    expect(asked?.get('redirect_uri')).toBe(`${new URL(page.url()).origin}${RETURN_PATH}`);
    // A browser has nowhere to keep one, and a public client that sends one is refused.
    expect(asked?.get('client_secret')).toBeNull();
    // No offline access asked for, so the instance has nothing to renew an authorisation with.
    expect(instance.asked?.search).not.toContain('offline');
  });

  test('names who is signed in, and signs out back to the open form it started as', async ({ page }) => {
    const report = await servedPage();
    await anInstance(page);

    await page.goto(report);
    await signInButton(page).click();

    // Back on the page it was asked from, rather than left on the address the instance sent it to.
    await expect(page).toHaveURL(new RegExp(`${report}$`));
    await expect(viewerMenu(page)).toBeVisible();

    await signOutOfReport(page);
    await expect(signInButton(page)).toBeVisible();
  });

  test('is still signed in in another tab, and on the landing page, having signed in once', async ({
    page,
    context,
  }) => {
    await anInstance(page);
    await page.goto(await servedPage());
    await signInButton(page).click();
    await expect(viewerMenu(page)).toBeVisible();

    const next = await context.newPage();
    await anInstance(next);
    await next.goto('/');

    await expect(next.getByText(`@${A_VIEWER.username}`).first()).toBeVisible();
    await next.close();
  });

  test('lands whoever signed in here on their own report, rather than back on this card', async ({ page }) => {
    const report = await servedPage();
    const [subject] = report.split('/').slice(1);
    // The subject of a report the store holds, so there is something of theirs to be sent to.
    await anInstance(page, { as: accountToken(A_VIEWER.id, subject) });

    await page.goto('/');
    await signInButton(page).click();

    await expect(page).toHaveURL(new RegExp(`${report}$`));
  });

  test('offers the reports it holds for somebody already signed in', async ({ page }) => {
    const report = await servedPage();
    const [subject, year] = report.split('/').slice(1);
    await anInstance(page, { as: accountToken(A_VIEWER.id, subject) });

    await page.goto('/');
    await signInButton(page).click();
    await expect(page).toHaveURL(new RegExp(`${report}$`));

    await page.goto('/');

    await expect(page.getByRole('link', { name: `Open my ${year}` })).toHaveAttribute('href', report);
    await expect(signOutButton(page)).toBeVisible();
  });

  test('says as much where nothing has been gathered for whoever signed in', async ({ page }) => {
    await anInstance(page);

    await page.goto('/');
    await signInButton(page).click();

    await expect(page.getByText('no Rebased here', { exact: false })).toBeVisible();
  });

  test('is a reference in a cookie no script reads, and the token in the tab that signed in alone', async ({
    page,
    context,
  }) => {
    await anInstance(page);
    await page.goto(await servedPage());
    await signInButton(page).click();
    await expect(viewerMenu(page)).toBeVisible();

    const kept = await page.evaluate(() => ({
      local: JSON.stringify(Object.entries(localStorage)),
      session: JSON.stringify(Object.entries(sessionStorage)),
      cookie: document.cookie,
    }));

    expect(kept.local).not.toContain(THE_TOKEN);
    expect(kept.session).toContain(THE_TOKEN);
    expect(`${kept.local}${kept.session}`).not.toContain('refresh');
    expect(kept.cookie).toBe('');

    const cookies = await context.cookies();
    const session = cookies.find(({ name }) => name === SESSION);

    expect(cookies.map(({ name }) => name)).toEqual([SESSION]);
    expect(session?.value).not.toContain(THE_TOKEN);
    // Whose it is is not the browser's to assert: #179 renders private figures off this answer.
    expect(session?.value).not.toContain(A_VIEWER.username);
    expect(session?.expires).toBeGreaterThan(0);
    expect(session?.httpOnly).toBe(true);
    expect(session?.sameSite).toBe('Lax');
  });

  // A token merely forgotten is one the instance answers for until its lifetime runs out.
  test('hands the authorisation back to the instance when signing out', async ({ page, context, request }) => {
    const theirs = accountToken(A_VIEWER.id, 'a-viewer-signing-out');
    await anInstance(page, { as: theirs });

    await page.goto(await servedPage());
    await signInButton(page).click();
    await expect(page.getByRole('button', { name: 'Signed in as @a-viewer-signing-out' })).toBeVisible();
    expect(await revoked(request)).not.toContain(theirs);

    await page.getByRole('button', { name: 'Signed in as @a-viewer-signing-out' }).click();
    await signOutButton(page).click();
    await expect(signInButton(page)).toBeVisible();

    await expect.poll(() => revoked(request)).toContain(theirs);
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => JSON.stringify(Object.entries(sessionStorage)))).not.toContain(theirs);
  });

  test('leaves a tab its token when another signs in again to gather, and gives both back on signing out', async ({
    page,
    context,
    request,
  }) => {
    const first = accountToken(A_VIEWER.id, 'a-viewer-in-a-first-tab');
    const second = accountToken(A_VIEWER.id, 'a-viewer-in-a-second-tab');
    const gatherIn = (tab: Page) => tab.getByRole('button', { name: /^Gather my \d{4}$/ });

    await anInstance(page, { as: first });
    await page.goto('/gather');
    await signInButton(page).click();
    await expect(gatherIn(page)).toBeVisible();

    const other = await context.newPage();
    await anInstance(other, { as: second });
    await other.goto('/gather');
    await other.getByRole('button', { name: 'Sign in again to gather in this tab' }).click();
    await expect(gatherIn(other)).toBeVisible();

    expect(await revoked(request)).not.toContain(first);

    await page.goto(await servedPage());
    await page.getByRole('button', { name: 'Signed in as @a-viewer-in-a-second-tab' }).click();
    await signOutButton(page).click();
    await expect(signInButton(page)).toBeVisible();

    await expect.poll(() => revoked(request)).toEqual(expect.arrayContaining([first, second]));
    await other.close();
  });

  test('is signed out of by another tab, the session being the service’s and not the tab’s', async ({
    page,
    context,
  }) => {
    await anInstance(page);
    await page.goto(await servedPage());
    await signInButton(page).click();
    await expect(viewerMenu(page)).toBeVisible();

    const other = await context.newPage();
    await other.goto(await servedPage());
    await viewerMenu(other).click();
    await signOutButton(other).click();
    await expect(signInButton(other)).toBeVisible();
    await other.close();

    await page.reload();
    await expect(signInButton(page)).toBeVisible();
  });

  test('returns to its open form when the authorisation expires under the reader', async ({ page }) => {
    // A CI runner can take longer than a second to load the page the sign-in lands on.
    const lifetime = 3;

    await anInstance(page, { lifetime, as: accountToken(A_VIEWER.id, A_VIEWER.username, { secondsLeft: lifetime }) });
    await page.goto(await servedPage());
    await signInButton(page).click();
    await expect(viewerMenu(page)).toBeVisible();

    await expect(signInButton(page)).toBeVisible({ timeout: 10_000 });
  });

  // The person at the authorisation screen said no. An answer rather than a fault.
  test('says so where the person refused, rather than signing in as nobody', async ({ page }) => {
    await anInstance(page, { refuses: 'access_denied' });
    await page.goto(await servedPage());
    await signInButton(page).click();

    await expect(page).toHaveURL(new RegExp(`${RETURN_PATH}\\?`));
    await expect(page.getByText('access_denied')).toBeVisible();
  });

  test.describe('on a machine that asks for dark', () => {
    test.use({ colorScheme: 'dark' });

    test('renders the pages that have no layout dark, not only the ones that do', async ({ page }) => {
      const background = async (where: string): Promise<string> => {
        await page.goto(where);
        return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      };

      const landing = await background('/');
      const missing = await background('/nobody-the-store-holds/2019');

      expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true);
      // The dark page background from `theme.css`, which is what the class is for.
      for (const [where, colour] of [
        ['/', landing],
        ['a report nobody has', missing],
      ]) {
        expect(colour, `${where} on a machine asking for dark`).toBe('rgb(37, 35, 42)');
      }
    });
  });

  test('opens a session only for a token this application was issued', async ({ request }) => {
    const opening = (issued: Issued) =>
      request.post(SESSION_PATH, {
        headers: { authorization: `Bearer ${accountToken(A_VIEWER.id, A_VIEWER.username, { issued })}` },
      });

    for (const issued of ['elsewhere', 'personal'] as const) {
      const refused = await opening(issued);

      expect(refused.status(), issued).toBe(401);
      expect(refused.headers()['set-cookie'], issued).toBeUndefined();
    }

    const opened = await opening('here');

    expect(opened.status()).toBe(200);
    expect(opened.headers()['set-cookie']).toContain(`${SESSION}=`);
  });

  test('finishes no authorisation this tab did not ask for', async ({ page }) => {
    await anInstance(page);
    await page.goto(`${RETURN_PATH}?code=an-authorisation-code&state=whatever`);

    await expect(page.getByText('asked for no authorisation')).toBeVisible();
  });
});
