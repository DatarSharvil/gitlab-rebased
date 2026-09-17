import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { PUBLISHED_FILES, type PublishedFile } from '~/cli/published_files';
import { ROOT } from '~/rules/tree';
import { openStore } from '~/service/serving/store';
import { PUBLISH_PATH } from '~/shared/publishing';
import { accountToken, instanceUrl } from './instance';

const run = promisify(execFile);

/**
 * The account a report is sent for, on the instance `e2e/instance_stub.ts` plays. Its own name and
 * number, so what arrives here joins the store the other specs read without being any of theirs.
 */
const THE_SENDER = { account: 8_100_004, username: 'rebased-sent-report' };

const SOMEBODY_ELSE = { account: 8_100_005, username: 'rebased-not-the-sender' };

/** The sender the issue names, which is a command rather than a request a spec can write. */
const THE_COMMAND_LINE = { account: 8_100_006, username: 'rebased-from-the-cli' };

const presenting = ({ account, username }: { account: number; username: string }): Record<string, string> => ({
  authorization: `Bearer ${accountToken(account, username)}`,
});

interface Held {
  readonly report: Record<string, unknown>;
  readonly year: string;
}

/**
 * A whole report to send, taken out of the store the seed filled and re-addressed to the sender:
 * which subject a report is about is `user_info`, and the account is what the service authorises on.
 */
const aReport = ({ account, username }: { account: number; username: string }): Held => {
  const store = openStore();

  try {
    const [first] = store.list();

    if (first === undefined) throw new Error('the store holds no report — run `pnpm store:seed` first');
    const held = store.find(first.username, first.year);

    if (held === undefined) throw new Error(`the store lost @${first.username} ${first.year} between two reads`);
    const report = held.report as { user_info: Record<string, unknown> };

    return {
      report: { ...report, user_info: { ...report.user_info, id: `gid://gitlab/User/${account}`, username } },
      year: held.year,
    };
  } finally {
    store.close();
  }
};

/** A report written out as the nine files the CLI leaves, which is what `--directory` reads. */
const onDisk = (report: Record<string, unknown>): string => {
  const directory = mkdtempSync(join(tmpdir(), 'rebased-sent-'));

  for (const file of PUBLISHED_FILES) {
    writeFileSync(join(directory, `${file}.json`), JSON.stringify(report[file as PublishedFile]));
  }
  return directory;
};

test.describe('a report sent over the wire', () => {
  // The sender #181 names, run as a person runs it: the flags, the token, the exit code and the
  // address it prints. Everything below this posts the request itself, which proves the route and
  // not the command.
  test('is sent by the command line, which says where it ended up', async ({ request, baseURL }) => {
    const { report, year } = aReport(THE_COMMAND_LINE);
    const directory = onDisk(report);

    try {
      const { stdout } = await run(
        'pnpm',
        ['exec', 'tsx', 'src/cli/publish.ts', '-s', baseURL ?? '', '-d', directory, '-y', year, '-i', instanceUrl()],
        { cwd: ROOT, env: { ...process.env, GITLAB_TOKEN: accountToken(THE_COMMAND_LINE.account, THE_COMMAND_LINE.username) } }, // prettier-ignore
      );

      expect(stdout).toContain(`${baseURL}/${THE_COMMAND_LINE.username}/${year}`);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }

    const served = await request.get(`/${THE_COMMAND_LINE.username}/${year}`);

    expect(served.status()).toBe(200);
    expect(await served.text()).toContain(`<title>GitLab Rebased ${year} - @${THE_COMMAND_LINE.username}`);
  });

  // The whole of what this slice is for: something else produced the report, and the page it is
  // served at is the page any other route would have produced.
  test('is served at the address the service answers with, as any other report is', async ({ request }) => {
    const { report, year } = aReport(THE_SENDER);

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_SENDER),
      data: { instanceUrl: instanceUrl(), year, report },
    });

    expect(answer.status()).toBe(200);
    expect(await answer.json()).toEqual({ url: `/${THE_SENDER.username}/${year}` });

    const served = await request.get(`/${THE_SENDER.username}/${year}`);

    expect(served.status()).toBe(200);
    expect(await served.text()).toContain(`<title>GitLab Rebased ${year} - @${THE_SENDER.username}`);
  });

  test('is refused where the request presents no credential, the instance having nobody to name', async ({
    request,
  }) => {
    const { report, year } = aReport(SOMEBODY_ELSE);

    const answer = await request.post(PUBLISH_PATH, { data: { instanceUrl: instanceUrl(), year, report } });

    expect(answer.status()).toBe(401);
    expect((await request.get(`/${SOMEBODY_ELSE.username}/${year}`)).status()).toBe(404);
  });

  // The stable id and never the username in the payload: a credential proves an account, and the
  // report says which account it is about.
  test('is refused where the credential is somebody else’s, whatever the report is addressed to', async ({
    request,
  }) => {
    const { report, year } = aReport(SOMEBODY_ELSE);

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_SENDER),
      data: { instanceUrl: instanceUrl(), year, report },
    });

    expect(answer.status()).toBe(403);
    expect((await request.get(`/${SOMEBODY_ELSE.username}/${year}`)).status()).toBe(404);
  });

  // The same gate a page's data goes through. The refusal names the file and the field path and
  // quotes no value out of it: it lands in the sender's output, which for a fork is a public log.
  test('is refused where it does not match the schemas, named by field and never by value', async ({ request }) => {
    const secret = 'a-private-project-path';
    const { report, year } = aReport(THE_SENDER);

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_SENDER),
      data: { instanceUrl: instanceUrl(), year, report: { ...report, user_info: [secret] } },
    });
    const { refused } = await answer.json();

    expect(answer.status()).toBe(422);
    expect(refused).toContain('user_info.json');
    expect(refused).not.toContain(secret);
  });

  // An account number is one instance's numbering, so a report gathered elsewhere cannot be matched
  // against the account this service was answered about.
  test('is refused where it was gathered from another instance than the service answers for', async ({ request }) => {
    const { report, year } = aReport(THE_SENDER);

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_SENDER),
      data: { instanceUrl: 'https://gitlab.elsewhere.example', year, report },
    });

    expect(answer.status()).toBe(409);
  });
});
