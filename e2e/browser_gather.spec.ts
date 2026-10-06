import { THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { accountIn } from '~/service/serving/viewing';
import { expect, test } from './forwarded';
import { accountToken } from './instance';
import { grantedToGather, sentHere, signedIn } from './signed_in';

const THE_SUBJECT = { account: accountIn(THE_SUBJECT_ID) ?? 0, username: CALIBRATED_WORLD.username };

const THE_GATHER_GRANT = accountToken(THE_SUBJECT.account, THE_SUBJECT.username, { secondsLeft: 3600 });

const YEAR = new Date().getFullYear();

test('a gather in the tab is sent with the session alone', async ({ page, context, baseURL }) => {
  const sent = await sentHere(context, baseURL ?? '');

  await grantedToGather(page, THE_GATHER_GRANT);
  await signedIn(context, baseURL ?? '', THE_SUBJECT, 3_600_000);

  await page.goto('/gather');
  await page.getByRole('button', { name: 'Let this tab gather' }).click();
  await page.getByRole('button', { name: `Gather my ${YEAR}` }).click();
  await page.getByRole('button', { name: 'Publish my report' }).click({ timeout: 45_000 });
  await page.getByRole('link', { name: `Open my ${YEAR}` }).click();

  await expect(page).toHaveTitle(`GitLab Rebased ${YEAR} - @${THE_SUBJECT.username}`);
  expect(sent.some((each) => each.includes('/publish'))).toBe(true);
  expect(sent.filter((each) => each.includes(THE_GATHER_GRANT))).toEqual([]);
});
