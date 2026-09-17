import { expect, type Page, test } from '@playwright/test';
import { PUBLISHED_FILES } from '~/cli/published_files';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { AUTHORISATION } from '~/service/authorising/browser';
import { accountToken, instanceUrl } from './instance';

/**
 * A gather reads who it is of off the instance and which year off the clock, so the account the
 * stub answers for has to be the person the world it answers out of is about.
 */
const THE_SUBJECT = { account: 8_100_003, username: CALIBRATED_WORLD.username };

const YEAR = new Date().getFullYear();

/** Every query a gather makes goes here, so this is what says whether one ran. */
const GRAPHQL = '/api/graphql';

/** Far longer than a run of this, so nothing but the case that wants it meets an expiry. */
const A_FULL_LIFETIME_MS = 60 * 60 * 1000;

/**
 * Well inside the run and well past its first figures, so what is asserted is a run stopping
 * mid-flight rather than one that never started. The stub paces the gather's routes, so a run costs
 * what the pace does rather than what the machine does, and this stays inside one on either.
 */
const RUNS_OUT_MS = 1_000;

/** Fifteen times the run the paced stub answers, and inside the timeout a test is given anyway. */
const A_WHOLE_RUN_MS = 45_000;

const held = (lifetimeMs: number): string =>
  encodeURIComponent(
    JSON.stringify({
      accessToken: accountToken(THE_SUBJECT.account, THE_SUBJECT.username),
      expiresAt: Date.now() + lifetimeMs,
    }),
  );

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

/**
 * One run, asserted a claim at a time. Serial and on one page because a gather is minutes of real
 * requests: a test apiece would be the same run over again, and the reload is a claim about the run
 * the tests before it watched.
 */
test.describe('a gather run in the browser', () => {
  let page: Page;
  const asked: string[] = [];

  test.beforeAll(async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL });

    await context.addCookies([{ name: AUTHORISATION, value: held(A_FULL_LIFETIME_MS), url: baseURL ?? '' }]);
    page = await context.newPage();
    page.on('request', (request) => asked.push(request.url()));

    await page.goto('/gather');
    await expect(page.getByText(`@${THE_SUBJECT.username}`)).toBeVisible();
  });

  test.afterAll(async () => {
    await page.close();
  });

  // The chain is not ordered by cost — the network graph alone is most of a run, and it runs second
  // to last — so the sets that can fill early are on the page for most of the run.
  test('counts a record set the moment it arrives, with the run still going', async () => {
    asked.length = 0;
    await gatherButton(page).click();

    await expect(page.getByText(/\d+ public issues/)).toBeVisible({ timeout: A_WHOLE_RUN_MS });
    await expect(page.getByText('Running')).toBeVisible();
    expect(await setsCounted(page)).toBeLessThan(PUBLISHED_FILES.length);
  });

  // The stretch where nothing arrives is most of a run, and a page that stopped changing is one a
  // reader reloads — which is the one thing that costs them the run.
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

  // A five-minute foreground tab loses to being backgrounded and to a phone reclaiming it, so what
  // arrived is written as it arrives. This is the reader who came back to the page.
  test('is found again after a reload, without being run a second time', async () => {
    asked.length = 0;
    await page.reload();

    await expect(page.getByText('Whole run')).toBeVisible();
    await expect(setHeading(page, 'User details')).toBeVisible();
    // Who is signed in is asked again, the page being new. Nothing is gathered again: every query
    // a run makes goes to the one route below, and the test before this one counts them.
    expect(asked.filter((url) => url.startsWith(`${instanceUrl()}${GRAPHQL}`))).toEqual([]);
  });
});

// The lifetime is an administrator's setting, documented down to five minutes and readable off no
// answer but the one the token arrived in — so a run outliving its own authorisation is the normal
// case on some instance rather than an edge of one.
test('a gather whose authorisation runs out mid-flight', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  // What the card says of a run that stopped: how far it got, and that the time on it is not a
  // whole run's. Why it stopped is recorded on the run rather than rendered — `gathering.test.ts`.
  const stopped = (page: Page) => page.getByText('Stopped after');
  const signedIn = (lifetimeMs: number) =>
    context.addCookies([{ name: AUTHORISATION, value: held(lifetimeMs), url: baseURL ?? '' }]);

  // A full lifetime to arrive on the page with, and the short one written over it the moment
  // before the run starts: the run reads the cookie when it starts, so the lifetime is measured
  // from there rather than from a page load whose own cost would eat it.
  await signedIn(A_FULL_LIFETIME_MS);
  const page = await context.newPage();

  await page.goto('/gather');
  await expect(gatherButton(page)).toBeEnabled();

  await signedIn(RUNS_OUT_MS);
  await gatherButton(page).click();

  // Stopped rather than hung: the clock stops, and what it stopped at is not a whole run's time.
  await expect(stopped(page)).toBeVisible({ timeout: A_WHOLE_RUN_MS });
  await expect(page.getByText('Running')).toBeHidden();
  expect(await setsCounted(page)).toBeLessThan(PUBLISHED_FILES.length);
  await expect(setHeading(page, 'Issues')).toBeVisible();

  // Signing in again is what puts a reader back in front of it. The shelf is filed under the
  // account, and who that is is the instance's answer rather than the browser's — so a page with
  // nobody signed in has nothing to look a run up by.
  await signedIn(A_FULL_LIFETIME_MS);
  await page.reload();

  await expect(stopped(page)).toBeVisible();
  await expect(setHeading(page, 'Issues')).toBeVisible();
  await page.close();
});
