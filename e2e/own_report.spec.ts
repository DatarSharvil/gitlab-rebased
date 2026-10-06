import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { ROOT } from '~/rules/tree';
import { openPrivateWork } from '~/service/private/work';
import { accountIn } from '~/service/serving/viewing';
import { expect, test } from './forwarded';
import { accountToken, instanceUrl, SERVICE_ACCOUNT_TOKEN } from './instance';
import { aSession, grantedToGather, sentHere, signedIn } from './signed_in';
import { aSeededReport, storedAs } from './stored_reports';

const THE_SUBJECT = { account: 8_100_001, username: 'rebased-own-figures' };

const AN_HOUR_MS = 60 * 60 * 1000;

const PUBLIC_ONLY = 'does not include private work';

let year = '';

test.beforeAll(async () => {
  const seeded = await aSeededReport();
  const privateWork = openPrivateWork();
  year = seeded.year;

  await storedAs(seeded, {
    ...THE_SUBJECT,
    years: [year],
    provenance: { instanceUrl: instanceUrl(), gatheredAt: seeded.provenance.gatheredAt },
  });
  try {
    await privateWork.save({ account: THE_SUBJECT.account, year, part: { run_capabilities: { privateWork: true } } });
  } finally {
    await privateWork.close();
  }
});

test('a subject signed in is served their own page as a stranger is, but joined on the private side', async ({
  request,
}, { project }) => {
  const joining = project.name === 'private side';
  const address = `/${THE_SUBJECT.username}/${year}`;
  const theirs = await request.get(address, { headers: { cookie: (await aSession(THE_SUBJECT, AN_HOUR_MS)).cookie } });
  const anyone = await request.get(address);

  expect(theirs.status()).toBe(200);
  expect(await anyone.text()).toContain(PUBLIC_ONLY);
  expect((await theirs.text()).includes(PUBLIC_ONLY)).toBe(!joining);
  expect(theirs.headers()['cache-control']).toBe(joining ? 'private, no-store' : anyone.headers()['cache-control']);
});

test('a subject gathers their private work in the tab, and is served it joined where a stranger is not', async ({
  page,
  context,
  baseURL,
  request,
}, { project }) => {
  test.skip(project.name !== 'private side', 'only the private side gathers private work');
  test.slow();

  const gathering = { account: accountIn(THE_SUBJECT_ID) ?? 0, username: CALIBRATED_WORLD.username };
  const grant = accountToken(gathering.account, gathering.username, { secondsLeft: 3600 });
  const thisYear = String(new Date().getFullYear());
  const env = {
    ...process.env,
    REBASED_INSTANCE_URL: instanceUrl(),
    REBASED_SERVICE_ACCOUNT_TOKEN: SERVICE_ACCOUNT_TOKEN,
  };
  const publicOnly = ['exec', 'tsx', 'src/service/running/gather.ts', '-u', gathering.username, '-y', thisYear];
  const sent = await sentHere(context, baseURL ?? '');

  await promisify(execFile)('pnpm', publicOnly, { cwd: ROOT, env });
  await grantedToGather(page, grant);
  await signedIn(context, baseURL ?? '', gathering, AN_HOUR_MS);

  await page.goto('/');
  await page.getByRole('link', { name: 'Add my private work' }).click();
  await page.getByRole('button', { name: 'Let this tab gather' }).click();
  await page.getByRole('button', { name: `Gather my ${thisYear}` }).click();
  await page.getByRole('button', { name: 'Add my private work' }).click({ timeout: 45_000 });
  await page.getByRole('link', { name: `Open my ${thisYear}` }).click();

  await expect(page).toHaveTitle(`GitLab Rebased ${thisYear} - @${gathering.username}`);
  expect(await page.content()).not.toContain(PUBLIC_ONLY);
  expect(await (await request.get(`/${gathering.username}/${thisYear}`)).text()).toContain(PUBLIC_ONLY);
  expect(sent.filter((each) => each.includes(grant))).toEqual([]);
});
