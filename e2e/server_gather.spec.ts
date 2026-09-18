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

/**
 * The account the stub answers for, which is the account the world it answers out of is about: a
 * report is of one subject, and the instance is what says which.
 */
const THE_SUBJECT = { account: accountIn(THE_SUBJECT_ID) ?? 0, username: CALIBRATED_WORLD.username };

/**
 * Another year of that subject. The browser spec gathers the current one for the same account, and
 * a row is keyed on the account and the year — so this is a second report rather than a race for one.
 */
const YEAR = String(new Date().getFullYear() - 1);

test.describe.configure({ mode: 'serial' });

/** A gather is hundreds of paced requests: run once, and asserted a claim at a time. */
test.describe('a gather run on the server', () => {
  let said = '';

  test.beforeAll(async () => {
    const { stdout } = await run(
      'pnpm',
      ['exec', 'tsx', 'src/service/running/gather.ts', '-u', THE_SUBJECT.username, '-i', instanceUrl(), '-y', YEAR],
      { cwd: ROOT, env: { ...process.env, GITLAB_TOKEN: accountToken(THE_SUBJECT.account, THE_SUBJECT.username) } },
    );

    said = stdout;
  });

  // No browser did the work: a command read the instance, and what it collected is in the store the
  // service answers out of.
  test('is served at the address the service answers with, as any other report is', async ({ request }) => {
    expect(said).toContain(`Stored the report for @${THE_SUBJECT.username} ${YEAR}`);

    const served = await request.get(`/${THE_SUBJECT.username}/${YEAR}`);

    expect(served.status()).toBe(200);
    expect(await served.text()).toContain(`<title>GitLab Rebased ${YEAR} - @${THE_SUBJECT.username}`);
  });

  // The row is the only record that a run happened at all, and the only thing an operator has to
  // read while one is going.
  test('is written down as a run, as far as it got and when it stopped being one', () => {
    const store = openStore();

    try {
      const ran = store.runs().find(({ year }) => year === YEAR);

      expect(ran).toMatchObject({ username: THE_SUBJECT.username, instanceUrl: instanceUrl(), sets: PUBLISHED_FILES.length }); // prettier-ignore
      expect(ran?.endedAt).toBeDefined();
      expect(ran?.failure).toBeUndefined();
    } finally {
      store.close();
    }
  });

  // The whole of the log a run leaves on a server: what it cost, and nothing it read. Progress
  // chatter names projects, and an operator's log is nobody's who the run is about.
  test('says what it cost and nothing about whose work it read', () => {
    expect(said).toContain('API requests over');
    expect(said).toContain('network_graph');
    for (const { fullPath } of CALIBRATED_WORLD.projects) {
      expect(said, fullPath).not.toContain(fullPath);
    }
  });
});
