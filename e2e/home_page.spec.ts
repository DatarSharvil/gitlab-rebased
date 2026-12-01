import type { Page } from '@playwright/test';
import { expect, test } from './forwarded';
import { meta } from './page_source';
import { type Account, signedIn } from './signed_in';
import { aSeededReport, storedAs } from './stored_reports';

const WITH_ONE_YEAR = { account: 8_100_005, username: 'rebased-one-year-owner' };

const WITH_TWO_YEARS = { account: 8_100_006, username: 'rebased-two-year-owner' };

const A_VISITOR = { account: 8_100_007, username: 'rebased-visiting-reader' };

const AN_HOUR_MS = 60 * 60 * 1000;

const GATHER_ANOTHER = 'Gather another year…';

let year = '';

let older = '';

test.beforeAll(async () => {
  const seeded = await aSeededReport();
  year = seeded.year;
  older = String(Number(year) - 1);

  await storedAs(seeded, { ...WITH_ONE_YEAR, years: [year] });
  await storedAs(seeded, { ...WITH_TWO_YEARS, years: [year, older] });
});

const signedInAs = async (page: Page, baseURL: string | undefined, who: Account): Promise<void> => {
  if (baseURL === undefined) throw new Error('playwright.config.ts must set use.baseURL');
  await signedIn(page.context(), baseURL, who, AN_HOUR_MS);
};

const told = (page: Page, who: Account) =>
  expect(page.getByRole('button', { name: `Signed in as @${who.username}` })).toBeVisible();

const actionBarYear = (page: Page) => page.locator('#action-bar').getByRole('button', { name: year, exact: true });

test.describe('the home page', () => {
  test('is reached from the profile menu', async ({ page, baseURL }) => {
    await signedInAs(page, baseURL, A_VISITOR);
    await page.goto(`/${WITH_TWO_YEARS.username}/${year}/dashboard`);

    await page.getByRole('button', { name: `Signed in as @${A_VISITOR.username}` }).click();
    await page.getByRole('link', { name: 'Your years' }).click();

    await expect(page).toHaveURL(/\/$/);
  });

  test('is reached last in the action bar’s year menu, for the reader holding only that year', async ({
    page,
    baseURL,
  }) => {
    await signedInAs(page, baseURL, WITH_ONE_YEAR);
    await page.goto(`/${WITH_ONE_YEAR.username}/${year}/dashboard`);
    await told(page, WITH_ONE_YEAR);

    await actionBarYear(page).click();
    await expect(page.locator('#action-bar').getByRole('link').last()).toHaveText(GATHER_ANOTHER);
    await page.getByRole('link', { name: GATHER_ANOTHER }).click();

    await expect(page).toHaveURL(/\/$/);
  });

  test('is reached last in the start screen’s year menu, for the reader whose years they are', async ({
    page,
    baseURL,
  }) => {
    await signedInAs(page, baseURL, WITH_TWO_YEARS);
    await page.goto(`/${WITH_TWO_YEARS.username}/${older}`);
    await told(page, WITH_TWO_YEARS);

    await page.getByRole('button', { name: `Rebased ${older}` }).click();
    await page.getByRole('link', { name: GATHER_ANOTHER }).click();

    await expect(page).toHaveURL(/\/$/);
  });

  test('is not offered from a year menu to a reader whose years they are not', async ({ page, baseURL }) => {
    await signedInAs(page, baseURL, A_VISITOR);
    await page.goto(`/${WITH_TWO_YEARS.username}/${year}/dashboard`);
    await told(page, A_VISITOR);

    await actionBarYear(page).click();

    await expect(page.locator('#action-bar').getByRole('link', { name: older, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: GATHER_ANOTHER })).toHaveCount(0);
  });

  test('is reached from the page saying a year is not held', async ({ page }) => {
    const response = await page.goto(`/${WITH_ONE_YEAR.username}/2019`);

    expect(response?.status()).toBe(404);
    await page.getByRole('link', { name: 'Gather your own year' }).click();

    await expect(page).toHaveURL(/\/$/);
  });

  test('previews as GitLab Rebased, at an address a crawler can fetch', async ({ request, baseURL }) => {
    const source = await (await request.get('/')).text();
    const image = meta(source, 'property', 'og:image') ?? '';
    const preview = await request.get(image);

    expect(meta(source, 'name', 'twitter:card')).toBe('summary_large_image');
    expect(meta(source, 'name', 'twitter:image')).toBe(image);
    expect(meta(source, 'property', 'og:image:alt')).toBe(meta(source, 'name', 'twitter:image:alt'));
    expect(meta(source, 'property', 'og:image:alt')).toContain('tanuki');
    expect(image).toMatch(new RegExp(`^${baseURL}/_astro/preview\\.[\\w-]+\\.png$`));
    expect(preview.status()).toBe(200);
    expect(preview.headers()['content-type']).toBe('image/png');
  });
});
