import type { Page } from '@playwright/test';
import { PUBLISHED_FILES } from '~/cli/published_files';
import { THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { accountIn } from '~/service/serving/viewing';
import { SESSION } from '~/service/session/jar';
import { expect, test } from './forwarded';
import { instanceUrl } from './instance';
import { aSession, heldInTheTab, signedIn } from './signed_in';

const THE_SUBJECT = { account: accountIn(THE_SUBJECT_ID) ?? 0, username: CALIBRATED_WORLD.username };

const YEAR = new Date().getFullYear();

/** Every query a gather makes goes here, so this is what says whether one ran. */
const GRAPHQL = '/api/graphql';

/** Far longer than a run of this, so nothing but the case that wants it meets an expiry. */
const A_FULL_LIFETIME_MS = 60 * 60 * 1000;

const RUNS_OUT_MS = 1_000;

/** Fifteen times the run the paced stub answers, and inside the timeout a test is given anyway. */
const A_WHOLE_RUN_MS = 45_000;

const gatherButton = (page: Page) => page.getByRole('button', { name: `Gather my ${YEAR}` });

const setHeading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });

const reported = (page: Page, label: string) => page.locator('dl > div', { hasText: label }).locator('dd');

/** What the page says a run took, in the seconds it says it in. */
const timing = async (page: Page, label: string): Promise<number> =>
  Number.parseFloat(await reported(page, label).innerText());

/** How many of a whole report the page says it has, off `n of 9`. */
const setsCounted = async (page: Page): Promise<number> =>
  Number.parseInt(await reported(page, 'Record sets').innerText(), 10);

test.describe.configure({ mode: 'serial' });

test.describe('a gather run in the browser', () => {
  let page: Page;
  const asked: string[] = [];

  test.beforeAll(async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL });

    await signedIn(context, baseURL ?? '', THE_SUBJECT, A_FULL_LIFETIME_MS);
    page = await context.newPage();
    page.on('request', (request) => asked.push(request.url()));

    await page.goto('/gather');
    await expect(page.getByText(`@${THE_SUBJECT.username}`)).toBeVisible();
  });

  test.afterAll(async () => {
    await page.close();
  });

  test('counts a record set the moment it arrives, with the run still going', async () => {
    asked.length = 0;
    await gatherButton(page).click();

    await expect(page.getByText(/\d+ public issues/)).toBeVisible({ timeout: A_WHOLE_RUN_MS });
    await expect(page.getByText('Running')).toBeVisible();
    expect(await setsCounted(page)).toBeLessThan(PUBLISHED_FILES.length);
  });

  test('names what it has still to collect, and counts none of it', async () => {
    await expect(setHeading(page, 'User details')).toBeVisible();

    await expect(page.getByText(/\d+ users/)).toBeHidden();
    await expect(page.getByText('Running')).toBeVisible();
  });

  test('collects every record set a report is made of, and counts each', async () => {
    await expect(page.getByText('Whole run')).toBeVisible({ timeout: A_WHOLE_RUN_MS });

    for (const set of ['Run capabilities', 'Issues', 'Authored merge requests', 'Network graph', 'User details']) {
      await expect(setHeading(page, set)).toBeVisible();
    }

    expect(await setsCounted(page)).toBe(PUBLISHED_FILES.length);
    await expect(page.getByText(/\d+ users/)).toBeVisible();
    await expect(page.getByText('Running')).toBeHidden();
    await expect(gatherButton(page)).toBeEnabled();
  });

  // The two figures the page reports of itself, and the whole of why it reports as it goes.
  test('had its first figure on the page well before the run was over', async () => {
    expect(await timing(page, 'First figure after')).toBeLessThan(await timing(page, 'Whole run'));
  });

  test('read the instance and asked this service for nothing at all while it ran', () => {
    expect(asked.filter((url) => url.startsWith(`${instanceUrl()}${GRAPHQL}`)).length).toBeGreaterThan(10);
    expect(asked.filter((url) => !url.startsWith(instanceUrl()))).toEqual([]);
  });

  test('is published where the reader says so, and served at the address the page then offers', async ({ request }) => {
    await page.getByRole('button', { name: 'Publish my report' }).click();

    const open = page.getByRole('link', { name: `Open my ${YEAR}` });

    await expect(open).toBeVisible();
    expect(await open.getAttribute('href')).toBe(`/${THE_SUBJECT.username}/${YEAR}`);

    const served = await request.get(`/${THE_SUBJECT.username}/${YEAR}`);

    expect(served.status()).toBe(200);
    expect(await served.text()).toContain(`<title>GitLab Rebased ${YEAR} - @${THE_SUBJECT.username}`);
  });

  test('is found again after a reload, without being run a second time', async () => {
    asked.length = 0;
    await page.reload();

    await expect(page.getByText('Whole run')).toBeVisible();
    await expect(setHeading(page, 'User details')).toBeVisible();
    expect(asked.filter((url) => url.startsWith(`${instanceUrl()}${GRAPHQL}`))).toEqual([]);
  });
});

// An instance's token lifetime is documented down to five minutes.
test('a gather whose authorisation runs out mid-flight', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const stopped = (page: Page) => page.getByText('Stopped after');
  const { authorisation } = await signedIn(context, baseURL ?? '', THE_SUBJECT, A_FULL_LIFETIME_MS);
  const page = await context.newPage();

  await page.goto('/gather');
  await expect(gatherButton(page)).toBeEnabled();

  await heldInTheTab(page, { ...authorisation, expiresAt: Date.now() + RUNS_OUT_MS });
  await gatherButton(page).click();

  // Stopped rather than hung: the clock stops, and what it stopped at is not a whole run's time.
  await expect(stopped(page)).toBeVisible({ timeout: A_WHOLE_RUN_MS });
  await expect(page.getByText('Running')).toBeHidden();
  expect(await setsCounted(page)).toBeLessThan(PUBLISHED_FILES.length);
  await expect(setHeading(page, 'Issues')).toBeVisible();

  await page.reload();

  await expect(stopped(page)).toBeVisible();
  await expect(setHeading(page, 'Issues')).toBeVisible();
  await page.close();
});

test('offers a sign-in rather than a gather in a tab that did not sign in', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const { reference } = await aSession(THE_SUBJECT, A_FULL_LIFETIME_MS);

  await context.addCookies([{ name: SESSION, value: reference, url: baseURL ?? '', httpOnly: true }]);
  const page = await context.newPage();

  await page.goto('/gather');
  await expect(page.getByText(`@${THE_SUBJECT.username}`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in again to gather in this tab' })).toBeVisible();
  await expect(gatherButton(page)).toBeHidden();
  await context.close();
});
