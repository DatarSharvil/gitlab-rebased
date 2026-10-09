import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { Pool } from 'pg';
import { WITHOUT_THE_GRAPH } from '~/cli/published_files';
import { THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { ROOT } from '~/rules/tree';
import type { RunState } from '~/service/running/queue';
import { databaseUrl, openStore } from '~/service/serving/store';
import { accountIn } from '~/service/serving/viewing';
import { EVERY_RUN } from '~/service/testing/memoryStore';
import { instanceUrl, SERVICE_ACCOUNT_TOKEN } from './instance';
import { signedIn } from './signed_in';

const run = promisify(execFile);

const THE_SUBJECT = { account: accountIn(THE_SUBJECT_ID) ?? 0, username: CALIBRATED_WORLD.username };

const YEAR = String(new Date().getFullYear() - 1);

const AN_HOUR_MS = 60 * 60 * 1000;

const RESUMES_AT = '2027-01-02T16:04:05.000Z';

const WAITING_UNTIL = "Waiting for GitLab's rate limit until 16:04";

test.describe.configure({ mode: 'serial' });

test.use({ timezoneId: 'UTC' });

test.describe('a gather run on the server', () => {
  let said = '';
  let ended: Record<string, unknown> | undefined;

  test.beforeAll(async () => {
    const { stdout } = await run(
      'pnpm',
      ['exec', 'tsx', 'src/service/running/gather.ts', '-u', THE_SUBJECT.username, '-y', YEAR],
      {
        cwd: ROOT,
        env: {
          ...process.env,
          REBASED_INSTANCE_URL: instanceUrl(),
          REBASED_SERVICE_ACCOUNT_TOKEN: SERVICE_ACCOUNT_TOKEN,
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

  test('is served at the address the service answers with, as any other report is', async ({ request }) => {
    expect(ended).toMatchObject({ severity: 'INFO', outcome: 'stored' });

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
        sets: WITHOUT_THE_GRAPH.length,
      });
      expect(ran?.endedAt).toBeDefined();
      expect(ran?.failure).toBeUndefined();
    } finally {
      await store.close();
    }
  });

  test('says what it cost as fields, and nothing about whose work it read, nor whose year it was', () => {
    expect(ended).toMatchObject({
      sets: WITHOUT_THE_GRAPH.length,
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

test.describe('the graph of a year gathered on the server', () => {
  const impact = `/${THE_SUBJECT.username}/${YEAR}/impact`;

  test('was not gathered with the year, which a reader is told', async ({ page }) => {
    await page.goto(impact);

    await expect(page.getByText('No graph was gathered yet.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Get Graph' })).toHaveCount(0);
  });

  test('says to its subject where its run stands, waiting until when, and offers it again once stopped', async ({
    page,
    context,
    baseURL,
  }) => {
    let answering: RunState = { state: 'queued', position: 2 };
    const asked: unknown[] = [];

    await signedIn(context, baseURL ?? '', THE_SUBJECT, AN_HOUR_MS);
    await page.route('**/runs**', async (route) => {
      if (route.request().method() === 'POST') {
        asked.push(route.request().postDataJSON());
        answering = { state: 'queued', position: 1 };
      }
      await route.fulfill({ json: answering });
    });
    await page.goto(impact);

    await expect(page.getByText('Your graph is number 2 in the queue.')).toBeVisible();
    answering = { state: 'waiting', until: RESUMES_AT, sets: 0, of: 1 };
    await expect(page.getByText(`Gathering your graph. ${WAITING_UNTIL}.`)).toBeVisible();
    answering = { state: 'stopped' };
    await expect(page.getByText('Gathering your graph stopped.')).toBeVisible();
    await page.getByRole('button', { name: 'Ask again' }).click();
    await expect(page.getByText('Your graph is number 1 in the queue.')).toBeVisible();
    expect(asked).toEqual([{ year: Number(YEAR), graph: true }]);
  });

  test('is gathered when its subject asks, saying roughly what it costs, and shown once stored', async ({
    page,
    context,
    baseURL,
  }) => {
    await signedIn(context, baseURL ?? '', THE_SUBJECT, AN_HOUR_MS);
    await page.goto(impact);
    await expect(page.getByText(/It takes about \d+ requests to GitLab/)).toBeVisible();
    await page.getByRole('button', { name: 'Get Graph' }).click();

    await expect(page.locator('astro-island[opts*="GitLabNetworkGraphFilters"]')).toHaveCount(1, { timeout: 50_000 });
  });

  test('is shown to anybody once stored', async ({ page }) => {
    await page.goto(impact);

    await expect(page.locator('astro-island[opts*="GitLabNetworkGraphFilters"]')).toHaveCount(1);
    await expect(page.getByText('No graph was gathered yet.')).toHaveCount(0);
  });
});

test.describe('a run a signed-in subject asks for', () => {
  const THIS_YEAR = String(new Date().getUTCFullYear());

  test.beforeEach(async () => {
    const pool = new Pool({ connectionString: databaseUrl() });

    try {
      await pool.query('DELETE FROM reports WHERE subject_id = $1 AND year = $2', [THE_SUBJECT_ID, THIS_YEAR]);
    } finally {
      await pool.end();
    }
  });

  test('is gathered on the server, and the page links the report it stored', async ({ page, context, baseURL }) => {
    await signedIn(context, baseURL ?? '', THE_SUBJECT, AN_HOUR_MS);
    await page.goto('/');
    await page.getByRole('button', { name: `Gather my ${THIS_YEAR}` }).click();
    await page.getByRole('link', { name: `Open my ${THIS_YEAR}` }).click({ timeout: 50_000 });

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

    await expect(page.getByText(`Gathering your ${THIS_YEAR}: 3 of 8 record sets. ${WAITING_UNTIL}.`)).toBeVisible();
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
    await page.getByRole('link', { name: `Open my ${YEAR}` }).click({ timeout: 50_000 });

    await expect(page).toHaveTitle(`GitLab Rebased ${YEAR} - @${THE_SUBJECT.username}`);
  });
});
