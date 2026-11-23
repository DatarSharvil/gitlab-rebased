import type { APIRequestContext, Page } from '@playwright/test';
import { RETURN_PATH, SIGN_IN_SCOPE } from '~/service/authorising/authorisation';
import { openStore } from '~/service/serving/store';
import { accountIn } from '~/service/serving/viewing';
import { SESSION } from '~/service/session/jar';
import { LIFETIME_SECONDS } from '~/service/testing/authorisationDouble';
import { expect, test } from './forwarded';
import { accountToken, instanceUrl, REVOKED_PATH } from './instance';
import { aSeededReport } from './stored_reports';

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

const A_VIEWER = { id: 7, username: 'a-signed-in-viewer' };

const THE_TOKEN = accountToken(A_VIEWER.id, A_VIEWER.username);

const AUTHORIZE = /\/oauth\/authorize\?/;
const TOKEN = /\/oauth\/token$/;

const CORS = { 'access-control-allow-origin': '*' };

interface Answering {
  readonly lifetime?: number;
  readonly refuses?: string;
  readonly as?: string;
}

const anInstance = async (page: Page, over: Answering = {}): Promise<void> => {
  await page.route(AUTHORIZE, async (route) => {
    const asked = new URL(route.request().url());
    const back = new URL(asked.searchParams.get('redirect_uri') ?? '');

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
        // GitLab answers with one whether or not anyone asked.
        refresh_token: 'a-refresh-token',
        scope: SIGN_IN_SCOPE,
      },
    }),
  );
};

const revoked = async (request: APIRequestContext): Promise<string[]> =>
  (await (await request.get(`${instanceUrl()}${REVOKED_PATH}`)).json()).revoked;

const signInButton = (page: Page) => page.getByRole('button', { name: 'Sign in with GitLab' });
const signOutButton = (page: Page) => page.getByRole('button', { name: 'Sign out' });
const signedIn = (page: Page, username = A_VIEWER.username) => page.getByText(`signed in as @${username}`);

test.describe('signing in with GitLab', () => {
  test('names who is signed in, and signs out back to the sign-in it started from', async ({ page }) => {
    await anInstance(page);

    await page.goto('/');
    await signInButton(page).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(signedIn(page)).toBeVisible();

    await signOutButton(page).click();
    await expect(signInButton(page)).toBeVisible();
  });

  test('names nobody and offers no way out on a report, even to somebody signed in', async ({ page, context }) => {
    await anInstance(page);
    await page.goto('/');
    await signInButton(page).click();
    await expect(signedIn(page)).toBeVisible();

    await page.goto(await servedPage());
    await page.waitForLoadState('networkidle');

    expect((await context.cookies()).map(({ name }) => name)).toContain(SESSION);
    await expect(page.getByRole('button', { name: `Signed in as @${A_VIEWER.username}` })).toHaveCount(0);
    await expect(signOutButton(page)).toHaveCount(0);
    await expect(signInButton(page)).toHaveCount(0);
  });

  test('is still signed in in another tab, having signed in once', async ({ page, context }) => {
    await anInstance(page);
    await page.goto('/');
    await signInButton(page).click();
    await expect(signedIn(page)).toBeVisible();

    const next = await context.newPage();
    await anInstance(next);
    await next.goto('/');

    await expect(next.getByText(`@${A_VIEWER.username}`).first()).toBeVisible();
    await next.close();
  });

  test('offers the reports its account holds for somebody already signed in', async ({ page }) => {
    const { subjectId, username, year } = await aSeededReport();
    const report = `/${username}/${year}`;
    await anInstance(page, { as: accountToken(accountIn(subjectId) ?? 0, username) });

    await page.goto('/');
    await signInButton(page).click();
    await expect(page).toHaveURL(new RegExp(`${report}$`));

    await page.goto('/');
    await page.getByText('My years').click();

    await expect(page.getByRole('link', { name: `Open my ${year}` })).toHaveAttribute('href', report);
    await expect(signOutButton(page)).toBeVisible();
  });

  test('offers a read-only sign-in under the cover’s title, then names who signed in beside a way out', async ({
    page,
  }) => {
    await anInstance(page);

    await page.goto('/');
    await expect(page.getByRole('heading', { name: `Rebased ${new Date().getUTCFullYear()}` })).toBeVisible();
    await expect(page.getByText('read-only, nothing is posted')).toBeVisible();
    await signInButton(page).click();

    await expect(page.getByText(`signed in as @${A_VIEWER.username}`)).toBeVisible();
    await expect(signOutButton(page)).toBeVisible();
  });

  test('says as much where nothing has been gathered for whoever signed in', async ({ page }) => {
    await anInstance(page);

    await page.goto('/');
    await signInButton(page).click();

    await expect(page.getByText('no Rebased here', { exact: false })).toBeVisible();
  });

  test('is a reference in a cookie no script reads, the tab keeping no token once signed in', async ({
    page,
    context,
  }) => {
    await anInstance(page);
    await page.goto('/');
    await signInButton(page).click();
    await expect(signedIn(page)).toBeVisible();

    const kept = await page.evaluate(() => ({
      local: JSON.stringify(Object.entries(localStorage)),
      session: JSON.stringify(Object.entries(sessionStorage)),
      cookie: document.cookie,
    }));

    expect(`${kept.local}${kept.session}`).not.toContain(THE_TOKEN);
    expect(`${kept.local}${kept.session}`).not.toContain('refresh');
    expect(kept.cookie).toBe('');

    const cookies = await context.cookies();
    const session = cookies.find(({ name }) => name === SESSION);

    expect(cookies.map(({ name }) => name)).toEqual([SESSION]);
    expect(session?.value).not.toContain(THE_TOKEN);
    expect(session?.value).not.toContain(A_VIEWER.username);
    expect(session?.expires).toBeGreaterThan(0);
    expect(session?.httpOnly).toBe(true);
    expect(session?.sameSite).toBe('Lax');
  });

  // A token merely forgotten is one the instance answers for until its lifetime runs out.
  test('hands the authorisation back to the instance when signing out', async ({ page, context, request }, run) => {
    const username = `a-viewer-signing-out-${run.repeatEachIndex}`;
    const theirs = accountToken(A_VIEWER.id, username);
    await anInstance(page, { as: theirs });

    await page.goto('/');
    await signInButton(page).click();
    await expect(signedIn(page, username)).toBeVisible();
    expect(await revoked(request)).not.toContain(theirs);

    await signOutButton(page).click();
    await expect(signInButton(page)).toBeVisible();

    await expect.poll(() => revoked(request)).toContain(theirs);
    await expect.poll(() => context.cookies()).toEqual([]);
    expect(await page.evaluate(() => JSON.stringify(Object.entries(sessionStorage)))).not.toContain(theirs);
  });

  test('is signed out of by another tab, the session being the service’s and not the tab’s', async ({
    page,
    context,
  }) => {
    await anInstance(page);
    await page.goto('/');
    await signInButton(page).click();
    await expect(signedIn(page)).toBeVisible();

    const other = await context.newPage();
    await other.goto('/');
    await signOutButton(other).click();
    await expect(signInButton(other)).toBeVisible();
    await other.close();

    await page.reload();
    await expect(signInButton(page)).toBeVisible();
  });

  test('offers to sign in again when the authorisation expires under the reader', async ({ page }) => {
    // A CI runner can take longer than a second to load the page the sign-in lands on.
    const lifetime = 3;

    await anInstance(page, { lifetime, as: accountToken(A_VIEWER.id, A_VIEWER.username, { secondsLeft: lifetime }) });
    await page.goto('/');
    await signInButton(page).click();
    await expect(signedIn(page)).toBeVisible();

    await expect(signInButton(page)).toBeVisible({ timeout: 10_000 });
  });

  test('says so where the person refused, rather than signing in as nobody', async ({ page }) => {
    await anInstance(page, { refuses: 'access_denied' });
    await page.goto('/');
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

      expect(await page.evaluate(() => document.documentElement.classList.contains('gl-dark'))).toBe(true);
      for (const [where, colour] of [
        ['/', landing],
        ['a report nobody has', missing],
      ]) {
        expect(colour, `${where} on a machine asking for dark`).toBe('rgb(5, 4, 8)');
      }
    });
  });
});
