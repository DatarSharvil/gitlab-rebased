import { expect, test } from './forwarded';
import { signedIn } from './signed_in';
import { aSeededReport, storedAs } from './stored_reports';

const THE_SUBJECT = { account: 8_100_002, username: 'rebased-taking-down' };

const AN_HOUR_MS = 60 * 60 * 1000;

test('a subject takes a year down from the landing page, and its address is a miss', async ({
  page,
  context,
  baseURL,
  request,
}) => {
  const seeded = await aSeededReport();
  const { year } = seeded;

  await storedAs(seeded, { ...THE_SUBJECT, years: [year] });
  await signedIn(context, baseURL ?? '', THE_SUBJECT, AN_HOUR_MS);

  await page.goto('/');
  await page.getByText('My years (1)').click();
  await page.getByRole('button', { name: `Delete my ${year}` }).click();
  await expect(page.getByRole('button', { name: 'No' })).toBeVisible();
  await page.getByRole('button', { name: 'Yes' }).click();

  await expect(page.getByText('no Rebased here', { exact: false })).toBeVisible();
  expect((await request.get(`/${THE_SUBJECT.username}/${year}`)).status()).toBe(404);
});
