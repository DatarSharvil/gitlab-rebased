import { THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { accountIn } from '~/service/serving/viewing';
import { expect, test } from './forwarded';
import { accountToken } from './instance';
import { signedIn } from './signed_in';

const THE_SUBJECT = { account: accountIn(THE_SUBJECT_ID) ?? 0, username: CALIBRATED_WORLD.username };

const THE_GATHER_GRANT = accountToken(THE_SUBJECT.account, THE_SUBJECT.username, { secondsLeft: 3600 });

const YEAR = new Date().getFullYear();

const PACED_FOR_A_MINUTE_MS = 60_000;

test('a gather in the tab is sent with the session alone', async ({ page, context, baseURL }) => {
  test.setTimeout(test.info().timeout + PACED_FOR_A_MINUTE_MS);
  const sent: string[] = [];

  await context.route(`${baseURL}/**`, async (route) => {
    const request = route.request();

    sent.push(JSON.stringify([request.url(), await request.allHeaders(), request.postData()]));
    await route.fallback();
  });
  await page.route(/\/oauth\/authorize\?/, (route) => {
    const asked = new URL(route.request().url());
    const back = new URL(asked.searchParams.get('redirect_uri') ?? '');

    back.search = new URLSearchParams({ code: 'a-code', state: asked.searchParams.get('state') ?? '' }).toString();
    return route.fulfill({ status: 302, headers: { location: back.href } });
  });
  await page.route(/\/oauth\/token$/, (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { access_token: THE_GATHER_GRANT, expires_in: 3600 },
    }),
  );
  await signedIn(context, baseURL ?? '', THE_SUBJECT, 3_600_000);

  await page.goto('/gather');
  await page.getByRole('button', { name: 'Let this tab gather' }).click();
  await page.getByRole('button', { name: `Gather my ${YEAR}` }).click();
  await page.getByRole('button', { name: 'Publish my report' }).click({ timeout: 45_000 + PACED_FOR_A_MINUTE_MS });
  await page.getByRole('link', { name: `Open my ${YEAR}` }).click();

  await expect(page).toHaveTitle(`GitLab Rebased ${YEAR} - @${THE_SUBJECT.username}`);
  expect(sent.some((each) => each.includes('/publish'))).toBe(true);
  expect(sent.filter((each) => each.includes(THE_GATHER_GRANT))).toEqual([]);
});
