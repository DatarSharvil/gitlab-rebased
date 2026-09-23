import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { PUBLISHED_FILES } from '~/cli/published_files';
import { THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { ROOT } from '~/rules/tree';
import { openStore } from '~/service/serving/store';
import { accountIn } from '~/service/serving/viewing';
import { accountToken, instanceUrl } from './instance';

const run = promisify(execFile);

const THE_SUBJECT = { account: accountIn(THE_SUBJECT_ID) ?? 0, username: CALIBRATED_WORLD.username };

const YEAR = String(new Date().getFullYear() - 1);

test.describe.configure({ mode: 'serial' });

/** A gather is hundreds of paced requests: run once, and asserted a claim at a time. */
test.describe('a gather run on the server', () => {
  let said = '';
  let ended: Record<string, unknown> | undefined;

  test.beforeAll(async () => {
    const { stdout } = await run(
      'pnpm',
      ['exec', 'tsx', 'src/service/running/gather.ts', '-u', THE_SUBJECT.username, '-i', instanceUrl(), '-y', YEAR],
      {
        cwd: ROOT,
        env: { ...process.env, GITLAB_TOKEN: accountToken(THE_SUBJECT.account, THE_SUBJECT.username) },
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
      const ran = (await store.runs()).find(({ id }) => id === ended?.run_id);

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
