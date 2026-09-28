import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { DEMO_USERNAME } from '~/cli/fixtures/world';
import { PUBLISHED_FILES, type PublishedFile } from '~/cli/published_files';
import { CALIBRATED_WORLD, type WorldProject } from '~/cli/testing/world';
import { ROOT } from '~/rules/tree';
import { openStore } from '~/service/serving/store';
import { PUBLISH_PATH } from '~/shared/publishing';
import { expect, test } from './forwarded';
import { accountToken, type Issued, instanceUrl } from './instance';

const run = promisify(execFile);

const THE_SENDER = { account: 8_100_004, username: 'rebased-sent-report' };

const SOMEBODY_ELSE = { account: 8_100_005, username: 'rebased-not-the-sender' };

/** The sender the issue names, which is a command rather than a request a spec can write. */
const THE_COMMAND_LINE = { account: 8_100_006, username: 'rebased-from-the-cli' };

const THE_TAMPERER = { account: 8_100_007, username: 'rebased-tampered-report' };

const THE_RESPELLER = { account: 8_100_008, username: 'rebased-respelled-id' };

const THE_PERSONAL_TOKEN_HOLDER = { account: 8_100_009, username: 'rebased-personal-token' };

const THE_OTHER_APPLICATIONS_USER = { account: 8_100_010, username: 'rebased-another-application' };

const THE_INVENTOR = { account: 8_100_011, username: 'rebased-invented-record' };

const THE_IMPOSTOR = { account: 8_100_012, username: 'rebased-impostor' };

const THE_MISSHAPEN = { account: 8_100_013, username: 'rebased-misshapen-report' };

const THE_STRANGER = { account: 8_100_014, username: 'rebased-another-instance' };

const A_PRIVATE_PROJECT = ((): WorldProject => {
  const found = CALIBRATED_WORLD.projects.find(({ visibility }) => visibility === 'private');

  if (found === undefined) throw new Error('The instance stub holds no private project to send a record into');
  return found;
})();

const presenting = (
  { account, username }: { account: number; username: string },
  issued: Issued = 'here',
): Record<string, string> => ({
  authorization: `Bearer ${accountToken(account, username, { issued })}`,
});

interface Held {
  readonly report: Record<string, unknown>;
  readonly year: string;
}

const aReport = async ({ account, username }: { account: number; username: string }): Promise<Held> => {
  const store = openStore();

  try {
    const demo = (await store.list()).find(({ username }) => username === DEMO_USERNAME);

    if (demo === undefined)
      throw new Error(`the store holds no report of @${DEMO_USERNAME} — run \`pnpm store:seed\` first`);
    const held = await store.find(demo.username, demo.year);

    if (held === undefined) throw new Error(`the store lost @${demo.username} ${demo.year} between two reads`);
    // The seed's records link the instance it was generated for.
    const report = JSON.parse(
      JSON.stringify(held.report).replaceAll(`${held.provenance.instanceUrl}/`, `${instanceUrl()}/`),
    ) as { user_info: Record<string, unknown> };

    return {
      report: { ...report, user_info: { ...report.user_info, id: `gid://gitlab/User/${account}`, username } },
      year: held.year,
    };
  } finally {
    await store.close();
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
  test('is sent by the command line, which says where it ended up', async ({ request, baseURL }) => {
    const { report, year } = await aReport(THE_COMMAND_LINE);
    const directory = onDisk(report);

    try {
      const { stdout } = await run(
        'pnpm',
        ['exec', 'tsx', 'src/cli/publish.ts', '-s', baseURL ?? '', '-d', directory, '-y', year, '-i', instanceUrl()],
        {
          cwd: ROOT,
          env: {
            ...process.env,
            GITLAB_TOKEN: accountToken(THE_COMMAND_LINE.account, THE_COMMAND_LINE.username, { issued: 'personal' }),
          },
        },
      );

      expect(stdout).toContain(`${baseURL}/${THE_COMMAND_LINE.username}/${year}`);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }

    const served = await request.get(`/${THE_COMMAND_LINE.username}/${year}`);

    expect(served.status()).toBe(200);
    expect(await served.text()).toContain(`<title>GitLab Rebased ${year} - @${THE_COMMAND_LINE.username}`);
  });

  test('is served at the address the service answers with, as any other report is', async ({ request }) => {
    const { report, year } = await aReport(THE_SENDER);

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

  test('accepts a publish with the subject’s personal access token', async ({ request }) => {
    const { report, year } = await aReport(THE_PERSONAL_TOKEN_HOLDER);

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_PERSONAL_TOKEN_HOLDER, 'personal'),
      data: { instanceUrl: instanceUrl(), year, report },
    });

    expect(answer.status()).toBe(200);
    expect((await request.get(`/${THE_PERSONAL_TOKEN_HOLDER.username}/${year}`)).status()).toBe(200);
  });

  test('refuses a publish with an OAuth token another application was issued', async ({ request }) => {
    const { report, year } = await aReport(THE_OTHER_APPLICATIONS_USER);

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_OTHER_APPLICATIONS_USER, 'elsewhere'),
      data: { instanceUrl: instanceUrl(), year, report },
    });

    expect(answer.status()).toBe(401);
    expect((await request.get(`/${THE_OTHER_APPLICATIONS_USER.username}/${year}`)).status()).toBe(404);
  });

  test('is refused where the request presents no credential, the instance having nobody to name', async ({
    request,
  }) => {
    const { report, year } = await aReport(SOMEBODY_ELSE);

    const answer = await request.post(PUBLISH_PATH, { data: { instanceUrl: instanceUrl(), year, report } });

    expect(answer.status()).toBe(401);
    expect((await request.get(`/${SOMEBODY_ELSE.username}/${year}`)).status()).toBe(404);
  });

  test('is refused where the credential is somebody else’s, whatever the report is addressed to', async ({
    request,
  }) => {
    const { report, year } = await aReport(SOMEBODY_ELSE);

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_IMPOSTOR),
      data: { instanceUrl: instanceUrl(), year, report },
    });

    expect(answer.status()).toBe(403);
    expect((await request.get(`/${SOMEBODY_ELSE.username}/${year}`)).status()).toBe(404);
  });

  test('is refused where it does not match the schemas, named by field and never by value', async ({ request }) => {
    const secret = 'a-private-project-path';
    const { report, year } = await aReport(THE_MISSHAPEN);

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_MISSHAPEN),
      data: { instanceUrl: instanceUrl(), year, report: { ...report, user_info: [secret] } },
    });
    const { refused } = await answer.json();

    expect(answer.status()).toBe(422);
    expect(refused).toContain('user_info.json');
    expect(refused).not.toContain(secret);
  });

  test('refuses a report with a record the instance does not return', async ({ request }) => {
    const { report, year } = await aReport(THE_INVENTOR);
    const { issues } = report as { issues: { publicIssues: Record<string, string>[] } };
    const [first, ...rest] = issues.publicIssues;
    const invented = { ...first, iid: '4040', webUrl: first.webUrl.replace(/\d+$/, '4040') };

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_INVENTOR),
      data: {
        instanceUrl: instanceUrl(),
        year,
        report: { ...report, issues: { ...issues, publicIssues: [invented, ...rest] } },
      },
    });
    const { refused } = await answer.json();

    expect(answer.status()).toBe(422);
    expect(refused).toContain('Gather');
    expect(refused).not.toContain('4040');
    expect((await request.get(`/${THE_INVENTOR.username}/${year}`)).status()).toBe(404);
  });

  test('refuses a report with a record the instance does not return as public', async ({ request }) => {
    const { report, year } = await aReport(THE_TAMPERER);
    const { issues } = report as { issues: { publicIssues: Record<string, unknown>[] } };
    const [first, ...rest] = issues.publicIssues;

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_TAMPERER),
      data: {
        instanceUrl: instanceUrl(),
        year,
        report: {
          ...report,
          issues: { ...issues, publicIssues: [{ ...first, projectId: A_PRIVATE_PROJECT.gid }, ...rest] },
        },
      },
    });
    const { refused } = await answer.json();

    expect(answer.status()).toBe(422);
    expect(refused).toContain('Gather');
    expect(refused).not.toContain(A_PRIVATE_PROJECT.gid);
    expect((await request.get(`/${THE_TAMPERER.username}/${year}`)).status()).toBe(404);
  });

  test('keys a report on the account the instance answered for, not the id it was sent', async ({ request }) => {
    const { report, year } = await aReport(THE_RESPELLER);
    const { user_info } = report as { user_info: Record<string, unknown> };

    const sending = (id: string) =>
      request.post(PUBLISH_PATH, {
        headers: presenting(THE_RESPELLER),
        data: { instanceUrl: instanceUrl(), year, report: { ...report, user_info: { ...user_info, id } } },
      });

    await sending(`gid://gitlab/User/0${THE_RESPELLER.account}`);
    expect((await sending(`gid://gitlab/User/${THE_RESPELLER.account}`)).status()).toBe(200);

    const store = openStore();

    try {
      const rows = (await store.list()).filter(({ username }) => username === THE_RESPELLER.username);

      expect(rows).toEqual([
        { subjectId: `gid://gitlab/User/${THE_RESPELLER.account}`, username: THE_RESPELLER.username, year },
      ]);
    } finally {
      await store.close();
    }
  });

  test('is refused where it was gathered from another instance than the service answers for', async ({ request }) => {
    const { report, year } = await aReport(THE_STRANGER);

    const answer = await request.post(PUBLISH_PATH, {
      headers: presenting(THE_STRANGER),
      data: { instanceUrl: 'https://gitlab.elsewhere.example', year, report },
    });

    expect(answer.status()).toBe(409);
  });
});
