import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { Pool } from 'pg';
import { PUBLISHED_FILES } from '~/cli/published_files';
import { THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { ROOT } from '~/rules/tree';
import type { RunState } from '~/service/running/queue';
import { databaseUrl, openStore } from '~/service/serving/store';
import { accountIn } from '~/service/serving/viewing';
import { EVERY_RUN } from '~/service/testing/memoryStore';
import { instanceUrl, SERVICE_ACCOUNT_PER_MINUTE, SERVICE_ACCOUNT_TOKEN } from './instance';
import { aSession, signedIn } from './signed_in';

const run = promisify(execFile);

const THE_SUBJECT = { account: accountIn(THE_SUBJECT_ID) ?? 0, username: CALIBRATED_WORLD.username };

const YEAR = String(new Date().getFullYear() - 1);

const AN_HOUR_MS = 60 * 60 * 1000;

const RESUMES_AT = '2027-01-02T16:04:05.000Z';

const WAITING_UNTIL = "Waiting for GitLab's rate limit until 16:04";

const withoutTheYear = async (year: string): Promise<void> => {
  const pool = new Pool({ connectionString: databaseUrl() });

  try {
    await pool.query('DELETE FROM reports WHERE subject_id = $1 AND year = $2', [THE_SUBJECT_ID, year]);
  } finally {
    await pool.end();
  }
};

test.describe.configure({ mode: 'serial' });

test.use({ timezoneId: 'UTC' });

test.describe('a gather run on the server', () => {
  let said = '';
  let ended: Record<string, unknown> | undefined;

  test.beforeAll(async () => {
    await withoutTheYear(YEAR);
    const { stdout } = await run(
      'pnpm',
      ['exec', 'tsx', 'src/service/running/gather.ts', '-u', THE_SUBJECT.username, '-y', YEAR],
      {
        cwd: ROOT,
        env: {
          ...process.env,
          REBASED_INSTANCE_URL: instanceUrl(),
          REBASED_SERVICE_ACCOUNT_TOKEN: SERVICE_ACCOUNT_TOKEN,
          REBASED_REQUESTS_PER_MINUTE: SERVICE_ACCOUNT_PER_MINUTE,
        },
      },
    );

    said = stdout;
    ended = said
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .find(({ message }) => message === 'Gather ended');
  });

  test('answers as no report until its subject asks for the year, and is served from then on', async ({
    request,
    baseURL,
  }) => {
    expect(ended).toMatchObject({ severity: 'INFO', outcome: 'stored' });
    expect((await request.get(`/${THE_SUBJECT.username}/${YEAR}`)).status()).toBe(404);

    const { cookie } = await aSession(THE_SUBJECT, AN_HOUR_MS);
    const asked = await request.post('/runs', {
      headers: { cookie, origin: baseURL ?? '' },
      data: { year: Number(YEAR) },
    });

    expect(await asked.json()).toMatchObject({ state: 'stored', at: `/${THE_SUBJECT.username}/${YEAR}` });

    const served = await request.get(`/${THE_SUBJECT.username}/${YEAR}`);

    expect(served.status()).toBe(200);
    expect(await served.text()).toContain(`<title>GitLab Rebased ${YEAR} - @${THE_SUBJECT.username}`);
  });

  test('is written down as a run, as far as it got and when it stopped being one', async () => {
    const store = openStore();

    try {
      const ran = (await store.runs(EVERY_RUN)).find(({ id }) => id === ended?.run_id);

      expect(ran).toMatchObject({
        username: THE_SUBJECT.username,
        instanceUrl: instanceUrl(),
        sets: PUBLISHED_FILES.length,
      });
      expect(ran?.endedAt).toBeDefined();
      expect(ran?.failure).toBeUndefined();
    } finally {
      await store.close();
    }
  });

  test('says what it cost as fields, and nothing about whose work it read, nor whose year it was', () => {
    expect(ended).toMatchObject({
      sets: PUBLISHED_FILES.length,
      requests: expect.any(Number),
      elapsed_s: expect.any(Number),
    });
    expect(ended?.requests).toBeGreaterThan(0);
    expect(ended).not.toHaveProperty('failed_in');
    expect(said).not.toContain(THE_SUBJECT.username);
    for (const { fullPath } of CALIBRATED_WORLD.projects) {
      expect(said, fullPath).not.toContain(fullPath);
    }
  });
});

test.describe('a run a signed-in subject asks for', () => {
  const THIS_YEAR = String(new Date().getUTCFullYear());

  test.beforeEach(() => withoutTheYear(THIS_YEAR));

  test('is gathered on the server, and the page links the report it stored', async ({ page, context, baseURL }) => {
    await signedIn(context, baseURL ?? '', THE_SUBJECT, AN_HOUR_MS);
    await page.goto('/');
    await page.getByRole('button', { name: `Gather my ${THIS_YEAR}` }).click();
    await page.getByRole('link', { name: 'Start', exact: true }).click({ timeout: 50_000 });

    await expect(page).toHaveTitle(`GitLab Rebased ${THIS_YEAR} - @${THE_SUBJECT.username}`);
  });

  test('says while it waits on GitLab’s rate limit until when, and how far it got', async ({
    page,
    context,
    baseURL,
  }) => {
    const waiting: RunState = { state: 'waiting', until: RESUMES_AT, sets: 3, of: 8 };

    await signedIn(context, baseURL ?? '', THE_SUBJECT, AN_HOUR_MS);
    await page.route('**/runs', (route) => route.fulfill({ json: waiting }));
    await page.goto('/');
    await page.getByRole('button', { name: `Gather my ${THIS_YEAR}` }).click();

    await expect(page.getByRole('heading', { name: `Gathering your ${THIS_YEAR}.` })).toBeVisible();
    await expect(page.getByRole('status')).toHaveText(`3 of 8 record sets. ${WAITING_UNTIL}.`);
  });

  test('gathers again a year already held, picked from those since the account was created', async ({
    page,
    context,
    baseURL,
  }) => {
    await signedIn(context, baseURL ?? '', THE_SUBJECT, AN_HOUR_MS);
    await page.goto('/');
    await page.getByLabel('Year to gather').selectOption(YEAR);
    await page.getByRole('button', { name: `Gather my ${YEAR} again` }).click();
    await page.getByRole('link', { name: 'Start', exact: true }).click({ timeout: 50_000 });

    await expect(page).toHaveTitle(`GitLab Rebased ${YEAR} - @${THE_SUBJECT.username}`);
  });
});
