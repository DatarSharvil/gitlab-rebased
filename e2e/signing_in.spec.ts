import { expect, type Page, test } from '@playwright/test';
import { GRANT, RETURN_PATH } from '~/service/authorising/authorisation';
import { AUTHORISATION } from '~/service/authorising/browser';
import { openStore } from '~/service/serving/store';
import { LIFETIME_SECONDS } from '~/service/testing/authorisationDouble';

/**
 * A page the service can answer for, taken off the store rather than named here: `pnpm store:seed`
 * decides which reports there are, and any of them will do to sign in from.
 */
const servedPage = (): string => {
  const store = openStore();

  try {
    const [held] = store.list();

    if (held === undefined) throw new Error('the store holds no report — run `pnpm store:seed` first');
    return `/${held.username}/${held.year}`;
  } finally {
    store.close();
  }
};

/** Nobody the store holds a report for, so the page cannot be read as naming its own subject. */
const A_VIEWER = { id: 7, username: 'a-signed-in-viewer', name: 'A Signed In Viewer', avatar_url: null };

const AUTHORIZE = /\/oauth\/authorize\?/;
const TOKEN = /\/oauth\/token$/;
const REVOKE = /\/oauth\/revoke$/;
const USER = /\/api\/v4\/user$/;

/** Read in the handler rather than kept: a Playwright request outlives its route by nothing. */
interface Sent {
  readonly url: string;
  readonly body: string;
}

interface Stub {
  /** What the browser asked the authorisation endpoint for, for the test that is about the request. */
  asked: URL | undefined;
  /** Every request made of the instance, so a rule can say one was or was not made. */
  readonly sent: Sent[];
}

/**
 * The instance's half of the dance, as the browser asks it. Stubbed because a smoke run reaches no
 * GitLab; answered with the header that lets a browser read a cross-origin answer, because the
 * instance is a separate origin as a real one is. The preflight Chromium sends before the one
 * request here that needs one cannot be routed, and goes to `e2e/instance_stub.ts` instead.
 */
const CORS = { 'access-control-allow-origin': '*' };

const anInstance = async (page: Page, over: { lifetime?: number; refuses?: string } = {}): Promise<Stub> => {
  const stub: Stub = { asked: undefined, sent: [] };

  await page.route(AUTHORIZE, async (route) => {
    const asked = new URL(route.request().url());
    const back = new URL(asked.searchParams.get('redirect_uri') ?? '');

    stub.asked = asked;
    stub.sent.push({ url: asked.href, body: '' });
    back.search = new URLSearchParams(
      over.refuses === undefined
        ? { code: 'an-authorisation-code', state: asked.searchParams.get('state') ?? '' }
        : { error: over.refuses, state: asked.searchParams.get('state') ?? '' },
    ).toString();
    await route.fulfill({ status: 302, headers: { location: back.href } });
  });

  await page.route(TOKEN, (route) => {
    stub.sent.push({ url: route.request().url(), body: route.request().postData() ?? '' });
    return route.fulfill({
      headers: CORS,
      json: {
        access_token: 'an-access-token',
        token_type: 'Bearer',
        expires_in: over.lifetime ?? LIFETIME_SECONDS,
        // GitLab answers with one whether or not anyone asked. Nothing here may keep it.
        refresh_token: 'a-refresh-token',
        scope: GRANT,
      },
    });
  });

  await page.route(REVOKE, (route) => {
    stub.sent.push({ url: route.request().url(), body: route.request().postData() ?? '' });
    return route.fulfill({ headers: CORS, json: {} });
  });

  await page.route(USER, (route) => {
    stub.sent.push({ url: route.request().url(), body: '' });
    return route.fulfill({ headers: CORS, json: A_VIEWER });
  });

  return stub;
};

const signInButton = (page: Page) => page.getByRole('button', { name: 'Sign in with GitLab' });
const signOutButton = (page: Page) => page.getByRole('button', { name: 'Sign out' });
const signedIn = (page: Page) => page.getByText(`@${A_VIEWER.username}`).first();

const sentTo = ({ sent }: Stub, endpoint: RegExp): Sent[] => sent.filter(({ url }) => endpoint.test(url));

test.describe('signing in with GitLab', () => {
  // Somebody arriving knowing no username lands here. What signing in grants is described on no
  // screen — #206 is where that is decided, and the scope is named once, in one constant.
  test('is offered on the landing page, as a button and nothing describing it', async ({ page }) => {
    await page.goto('/');

    await expect(signInButton(page)).toBeVisible();
    await expect(page.getByText(GRANT, { exact: false })).toBeHidden();
  });

  test('is offered on a served report the same way', async ({ page }) => {
    await page.goto(servedPage());

    await expect(signInButton(page)).toBeVisible();
    await expect(page.getByText(GRANT, { exact: false })).toBeHidden();
  });

  test('asks the instance for an authorisation code, proved by a challenge and for one scope', async ({ page }) => {
    const instance = await anInstance(page);

    await page.goto(servedPage());
    await signInButton(page).click();
    await expect(signedIn(page)).toBeVisible();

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
    const report = servedPage();
    await anInstance(page);

    await page.goto(report);
    await signInButton(page).click();

    // Back on the page it was asked from, rather than left on the address the instance sent it to.
    await expect(page).toHaveURL(new RegExp(`${report}$`));
    await expect(signedIn(page)).toBeVisible();

    await signOutButton(page).click();
    await expect(signInButton(page)).toBeVisible();
  });

  // The whole reason the authorisation is in a cookie: a server cannot choose which projection of
  // a report to render without one, and a reader opening a second tab has not signed out.
  test('is still signed in in another tab, and on the landing page, having signed in once', async ({
    page,
    context,
  }) => {
    await anInstance(page);
    await page.goto(servedPage());
    await signInButton(page).click();
    await expect(signedIn(page)).toBeVisible();

    const next = await context.newPage();
    await anInstance(next);
    await next.goto('/');

    await expect(next.getByText(`@${A_VIEWER.username}`).first()).toBeVisible();
    await next.close();
  });

  // Somebody who started here came to read their own year, not to arrive back at the card they
  // started from. Signing in says who and says no year, so which one is asked rather than guessed.
  test('lands whoever signed in here on their own report, rather than back on this card', async ({ page }) => {
    const report = servedPage();
    const [subject] = report.split('/').slice(1);
    await anInstance(page);
    // The subject of a report the store holds, so there is something of theirs to be sent to.
    await page.route(USER, (route) => route.fulfill({ headers: CORS, json: { ...A_VIEWER, username: subject } }));

    await page.goto('/');
    await signInButton(page).click();

    await expect(page).toHaveURL(new RegExp(`${report}$`));
  });

  // Coming back to the card later is not signing in, so it offers rather than routes: signing out
  // is here, and a reader with more than one year has to be able to pick.
  test('offers the reports it holds for somebody already signed in', async ({ page }) => {
    const report = servedPage();
    const [subject, year] = report.split('/').slice(1);
    await anInstance(page);
    await page.route(USER, (route) => route.fulfill({ headers: CORS, json: { ...A_VIEWER, username: subject } }));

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

  // "We never write it down" is on the consent card, so it has to be true of the browser as well
  // as of the service: one cookie, nothing on the machine, and no refresh token anywhere.
  test('is a cookie and nothing a closed browser comes back to', async ({ page, context }) => {
    await anInstance(page);
    await page.goto(servedPage());
    await signInButton(page).click();
    await expect(signedIn(page)).toBeVisible();

    const kept = await page.evaluate(() => ({
      local: JSON.stringify(Object.entries(localStorage)),
      session: JSON.stringify(Object.entries(sessionStorage)),
    }));

    expect(kept.local).not.toContain('an-access-token');
    // The verifier was spent, so the tab is holding nothing either.
    expect(kept.session).not.toContain('an-access-token');
    expect(kept.local).not.toContain('refresh');

    const cookies = await context.cookies();
    const authorisation = cookies.find(({ name }) => name === AUTHORISATION);

    expect(cookies.map(({ name }) => name)).toEqual([AUTHORISATION]);
    expect(authorisation?.value).not.toContain('refresh');
    // Whose it is is not the browser's to assert: #179 renders private figures off this answer.
    expect(authorisation?.value).not.toContain(A_VIEWER.username);
    // The cookie cannot outlive what is in it.
    expect(authorisation?.expires).toBeGreaterThan(0);
    expect(authorisation?.httpOnly).toBe(false);
    expect(authorisation?.sameSite).toBe('Lax');
  });

  // A token merely forgotten is one the instance answers for until its lifetime runs out.
  test('hands the authorisation back to the instance when signing out', async ({ page, context }) => {
    const instance = await anInstance(page);

    await page.goto(servedPage());
    await signInButton(page).click();
    await expect(signedIn(page)).toBeVisible();
    expect(sentTo(instance, REVOKE)).toHaveLength(0);

    await signOutButton(page).click();
    await expect(signInButton(page)).toBeVisible();

    await expect.poll(() => sentTo(instance, REVOKE).length).toBe(1);
    expect(sentTo(instance, REVOKE)[0].body).toContain('an-access-token');
    expect(await context.cookies()).toEqual([]);
  });

  // The floor an instance's lifetime can be set to runs out while a page like this one is still
  // open. One second here, because the behaviour is the same at either length.
  test('returns to its open form when the authorisation expires under the reader', async ({ page }) => {
    await anInstance(page, { lifetime: 1 });
    await page.goto(servedPage());
    await signInButton(page).click();
    await expect(signedIn(page)).toBeVisible();

    await expect(signInButton(page)).toBeVisible({ timeout: 10_000 });
  });

  // The person at the authorisation screen said no. An answer rather than a fault.
  test('says so where the person refused, rather than signing in as nobody', async ({ page }) => {
    await anInstance(page, { refuses: 'access_denied' });
    await page.goto(servedPage());
    await signInButton(page).click();

    await expect(page).toHaveURL(new RegExp(`${RETURN_PATH}\\?`));
    await expect(page.getByText('access_denied')).toBeVisible();
  });

  // Dark mode on this site is the `dark` class on the document, which one script applies. The
  // pages that render no layout have to run it themselves, and for a while they did not: a reader
  // whose machine asks for dark got these in light, because a `dark:` utility with no class to
  // hang off does nothing. Asserted over the colour a reader sees rather than over the class.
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

  // The verifier is what proves the code, and it is in the tab that asked. A code arriving at any
  // other tab — a shared link, a reload of a spent address — buys nothing.
  test('finishes no authorisation this tab did not ask for', async ({ page }) => {
    await anInstance(page);
    await page.goto(`${RETURN_PATH}?code=an-authorisation-code&state=whatever`);

    await expect(page.getByText('asked for no authorisation')).toBeVisible();
  });
});
