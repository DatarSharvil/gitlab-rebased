import type { Page, Response } from '@playwright/test';
import { Pool } from 'pg';
import type { RunState } from '~/service/running/queue';
import { databaseUrl, openStore } from '~/service/serving/store';
import type { Round } from '~/web/sideQuest/bugRun/board';
import { replay, unpackLog } from '~/web/sideQuest/bugRun/world';
import { expect, test } from './forwarded';
import { signedIn } from './signed_in';
import { aSeededReport, storedAs } from './stored_reports';

const ON_THE_START_SCREEN = { account: 8_300_001, username: 'rebased-bug-runner' };

const ON_THE_LOADER = { account: 8_300_002, username: 'rebased-loader-runner' };

const AT_ITS_ADDRESS = { account: 8_300_003, username: 'rebased-typed-runner' };

const AN_HOUR_MS = 60 * 60 * 1000;

const ROUNDS_TO_SCORE_IN = 6;

const NEW_BEST_ON_THE_BOARD = 'New best on the board';

const subjectIdOf = ({ account }: { account: number }) => `gid://gitlab/User/${account}`;

const offTheBoard = async (who: { account: number }): Promise<void> => {
  const pool = new Pool({ connectionString: databaseUrl() });

  try {
    await pool.query('DELETE FROM bug_run_board WHERE subject_id = $1', [subjectIdOf(who)]);
  } finally {
    await pool.end();
  }
};

const bestOf = async (who: { account: number }) => {
  const store = openStore();

  try {
    return await store.bestOf(subjectIdOf(who));
  } finally {
    await store.close();
  }
};

const aRoundSent = (page: Page): Promise<Response> =>
  page.waitForResponse((answer) => new URL(answer.url()).pathname === '/bug-run/scores', { timeout: 30_000 });

const scoredRunningRight = async (page: Page, again: () => Promise<void>): Promise<number> => {
  for (let round = 1; round <= ROUNDS_TO_SCORE_IN; round++) {
    const sent = aRoundSent(page);

    await page.keyboard.down('ArrowRight');
    const answer = await sent;
    await page.keyboard.up('ArrowRight');

    expect(answer.status()).toBe(200);
    const { seed, log } = answer.request().postDataJSON() as Round;
    const { score } = replay(seed, unpackLog(log) ?? []);

    await expect(page.getByRole('heading', { name: 'Round over' })).toBeVisible();
    if (score > 0) return score;
    await expect(page.getByText(NEW_BEST_ON_THE_BOARD)).toHaveCount(0);
    await again();
  }
  throw new Error(`No round running right scored in ${ROUNDS_TO_SCORE_IN}`);
};

test.use({ reducedMotion: 'reduce' });

test.describe('a signed-in viewer’s round of Bug run', () => {
  test.setTimeout(180_000);

  test('played from the start screen reaches the board at the score the service played back, and says so', async ({
    page,
    context,
    baseURL,
  }) => {
    const seeded = await aSeededReport();

    await storedAs(seeded, { ...ON_THE_START_SCREEN, years: [seeded.year] });
    await offTheBoard(ON_THE_START_SCREEN);
    await signedIn(context, baseURL ?? '', ON_THE_START_SCREEN, AN_HOUR_MS);
    await page.goto(`/${ON_THE_START_SCREEN.username}/${seeded.year}#card`, { waitUntil: 'load' });
    await page.getByRole('button', { name: 'Main menu' }).click({ timeout: 10_000 });
    await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Bug run' }).click();
    await page.getByRole('navigation', { name: 'Bug run' }).getByRole('button', { name: 'Start' }).click();
    await page.getByRole('button', { name: 'Play', exact: true }).click();

    const score = await scoredRunningRight(page, () => page.getByRole('button', { name: 'Play again' }).click());

    expect(await bestOf(ON_THE_START_SCREEN)).toEqual(
      expect.objectContaining({ username: ON_THE_START_SCREEN.username, score }),
    );
    await expect(page.getByText(NEW_BEST_ON_THE_BOARD)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Leaderboard' })).toHaveAttribute('href', '/bug-run/leaderboard');
  });

  test('played on the loader while a year is gathered shows how to play the first time only, reaches the board, and says so with no way off the loader', async ({
    page,
    context,
    baseURL,
  }) => {
    const thisYear = new Date().getUTCFullYear();
    const waiting: RunState = { state: 'waiting', until: '2027-01-02T16:04:05.000Z', sets: 3, of: 8 };

    await offTheBoard(ON_THE_LOADER);
    await signedIn(context, baseURL ?? '', ON_THE_LOADER, AN_HOUR_MS);
    await page.route('**/runs', (route) => route.fulfill({ json: waiting }));
    await page.goto('/');
    await page.getByRole('button', { name: `Gather my ${thisYear}` }).click();
    await expect(page.getByRole('heading', { name: `Gathering your ${thisYear}.` })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('heading', { name: 'Bug run' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Play Bug run' })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('img', { name: 'Bug run' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bug run' })).toHaveCount(0);

    const score = await scoredRunningRight(page, () => page.getByRole('button', { name: 'Play again' }).click());

    expect(await bestOf(ON_THE_LOADER)).toEqual(expect.objectContaining({ username: ON_THE_LOADER.username, score }));
    await expect(page.getByText(NEW_BEST_ON_THE_BOARD)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Leaderboard' })).toHaveCount(0);
  });

  test('played at /bug-run reaches the board, whose Leaderboard leads to the board showing it as theirs', async ({
    page,
    context,
    baseURL,
  }) => {
    await offTheBoard(AT_ITS_ADDRESS);
    await signedIn(context, baseURL ?? '', AT_ITS_ADDRESS, AN_HOUR_MS);
    await page.goto('/bug-run', { waitUntil: 'load' });
    await page.getByRole('button', { name: 'Play', exact: true }).click({ timeout: 10_000 });

    const score = await scoredRunningRight(page, () => page.getByRole('button', { name: 'Play again' }).click());

    expect(await bestOf(AT_ITS_ADDRESS)).toEqual(expect.objectContaining({ username: AT_ITS_ADDRESS.username, score }));
    await expect(page.getByText(NEW_BEST_ON_THE_BOARD)).toBeVisible();

    await page.getByRole('link', { name: 'Leaderboard' }).click();
    await expect(page).toHaveURL(/\/bug-run\/leaderboard$/);
    await expect(page.getByRole('heading', { name: 'Leaderboard' })).toBeVisible();

    await page.goto(`/bug-run/leaderboard?q=${AT_ITS_ADDRESS.username.toUpperCase()}`, { waitUntil: 'load' });
    const row = page.getByRole('row', { name: new RegExp(`${AT_ITS_ADDRESS.username} you`) });

    await expect(row).toContainText(new Intl.NumberFormat('en-US').format(score));
    await expect(page.getByRole('button', { name: 'Sign in to join' })).toHaveCount(0);
  });
});

test.describe('Bug run on a served report’s start screen', () => {
  const opened = async (page: Page) => {
    const seeded = await aSeededReport();

    await page.goto(`/${seeded.username}/${seeded.year}#card`, { waitUntil: 'load' });
    await page.getByRole('button', { name: 'Main menu' }).click({ timeout: 10_000 });
    await page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Bug run' }).click();
    return { submenu: page.getByRole('navigation', { name: 'Bug run' }), report: `/${seeded.username}/${seeded.year}` };
  };

  test('opens Start and Leaderboard, Esc going back a step at a time', async ({ page }) => {
    const { submenu } = await opened(page);

    await expect(submenu.locator('[data-item]')).toHaveText(['Back', 'Start', 'Leaderboard']);
    await expect(submenu.getByRole('button', { name: 'Start' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(submenu.getByRole('button', { name: 'Start' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('navigation', { name: 'Main menu' }).getByRole('button', { name: 'Bug run' }),
    ).toBeFocused();
  });

  test('goes to the leaderboard from its Leaderboard, whose Back comes back to the report after a search', async ({
    page,
  }) => {
    const { submenu, report } = await opened(page);

    await page.keyboard.press('ArrowDown');
    await expect(submenu.getByRole('link', { name: 'Leaderboard' })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(/\/bug-run\/leaderboard$/);
    await expect(page.getByRole('heading', { name: 'Leaderboard' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back' })).toHaveAttribute('href', report);

    await page.getByRole('searchbox', { name: 'Search usernames' }).fill('nobody');
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page).toHaveURL(/\/bug-run\/leaderboard\?q=nobody$/);
    await expect(page.getByRole('link', { name: 'Back' })).toHaveAttribute('href', report);
  });
});

test.describe('the Bug run leaderboard', () => {
  test('asks a reader who is signed out to sign in to join', async ({ page }) => {
    await page.goto('/bug-run/leaderboard', { waitUntil: 'load' });

    await expect(page.getByRole('heading', { name: 'Leaderboard' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in to join' })).toBeVisible();
  });
});
