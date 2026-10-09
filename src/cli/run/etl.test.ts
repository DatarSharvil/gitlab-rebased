import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { asyncLocalScope } from '../async_scope';
import { GitLabApiClient, type GitLabTransport } from '../client';
import { checkPublishedData, fromDirectory, PUBLISHED_FILES } from '../published_data';
import { testConfig } from '../testing/etl_harness';
import { type DoubleOptions, gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '../testing/gitlab_double';
import { silentLogger } from '../testing/silent_logger';
import { WORLD } from '../testing/world';
import { GitLabETL } from './etl';
import { ConsoleLogger } from './logger';
import { ApiRequestError } from './request_failure';
import { type Sink, toDirectory } from './sink';

const runAgainst = async (options: DoubleOptions) => {
  const outputPath = await mkdtemp(join(tmpdir(), 'rebased-etl-'));
  const printed: string[] = [];
  const capture = (line: string) => {
    printed.push(line);
  };
  vi.spyOn(console, 'log').mockImplementation(capture);
  vi.spyOn(console, 'error').mockImplementation(capture);

  const config = testConfig({
    instanceUrl: WORLD.instanceUrl,
    username: WORLD.username,
    year: WORLD.year,
  });
  const logger = new ConsoleLogger();
  const client = new GitLabApiClient(logger, gitlabDouble(options));

  await new GitLabETL(client, logger, config, toDirectory(outputPath), asyncLocalScope()).run();

  const files = await readdir(outputPath);
  const read = async (file: string): Promise<unknown> => JSON.parse(await readFile(join(outputPath, file), 'utf8'));
  const everythingPublished = await Promise.all(files.map((file) => readFile(join(outputPath, file), 'utf8')));

  return {
    outputPath,
    files,
    read,
    published: everythingPublished.join('\n'),
    warnings: printed.filter((line) => line.includes('Could not read')),
  };
};

const gateFailures = async (outputPath: string) => {
  const parse = await checkPublishedData(fromDirectory(outputPath));
  return parse.success ? [] : parse.failures;
};

describe('a run that cannot read the projects it is not a member of', () => {
  const cleaning: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(cleaning.splice(0).map((path) => rm(path, { recursive: true, force: true })));
  });

  const run = async (options: DoubleOptions = NOTHING_FOREIGN_IS_READABLE) => {
    const result = await runAgainst(options);
    cleaning.push(result.outputPath);
    return result;
  };

  it('writes output the published-data gate accepts', async () => {
    const { outputPath } = await run();

    await expect(gateFailures(outputPath)).resolves.toEqual([]);
  });

  it('publishes nothing about a project it could not read', async () => {
    const { published, read } = await run();

    expect(published).not.toContain(WORLD.closedProject.fullPath);
    expect(published).not.toContain(WORLD.closedProject.name);
    expect(published).not.toContain(WORLD.closedGroup.fullPath);

    const reviewed = (await read('reviewed_merge_requests.json')) as {
      publicMergeRequests: unknown[];
      privateMergeRequests: unknown[];
    };
    expect(reviewed.publicMergeRequests).toEqual([]);
    expect(reviewed.privateMergeRequests).toHaveLength(1);
  });

  it('publishes the records it could read', async () => {
    const { read } = await run();

    const authored = (await read('authored_merge_requests.json')) as { publicMergeRequests: { iid: string }[] };
    expect(authored.publicMergeRequests).toHaveLength(1);
    expect(authored.publicMergeRequests[0].iid).toBe(WORLD.openMergeRequest.iid);

    const issues = (await read('issues.json')) as { publicIssues: unknown[]; privateIssues: unknown[] };
    expect(issues.publicIssues).toHaveLength(1);
    expect(issues.privateIssues).toHaveLength(1);
  });

  it('says in the log what each step could not read, and how much, and not again in a step that did not ask', async () => {
    const { warnings } = await run();

    expect(warnings).toHaveLength(3);
    expect(warnings.find((line) => line.includes('[Groups]'))).toContain('1 refused');
    expect(warnings.find((line) => line.includes('[Issues]'))).toContain(
      'Could not read 1 of the projects and groups this step asked for: 1 answered with no project or group',
    );
    expect(warnings.find((line) => line.includes('[Reviewed MRs]'))).toContain(
      'Could not read 2 of the projects and groups this step asked for: 2 answered with no project or group',
    );
  });

  it('says nothing of the kind when every project answers', async () => {
    const { warnings } = await run({});

    expect(warnings).toEqual([]);
  });

  it.each([
    ['/projects/:project', 'the project lookup every classification reaches', {}],
    ['/groups/:group', 'the group lookup', {}],
    ['/projects/:project/pipelines/:pipeline/jobs', 'the pipeline job list', {}],
    ['/projects/:project/issues/:issue/links', 'the link list a fine-grained token is left with', { granularToken: true }], // biome-ignore format: one case a line
    ['/projects/:project/merge_requests/:mergeRequest/related_issues', 'a merge request\u2019s related issues', {}],
  ] satisfies [string, string, DoubleOptions][])('finishes when %s is refused: %s', async (route, _what, options) => {
    const { files, outputPath } = await run({ ...options, refusedRoutes: [route] });

    expect(files).toHaveLength(PUBLISHED_FILES.length);
    await expect(gateFailures(outputPath)).resolves.toEqual([]);
  });

  it('finishes on a fine-grained token', async () => {
    const { files, outputPath, read } = await run({ ...NOTHING_FOREIGN_IS_READABLE, granularToken: true });

    expect(files).toHaveLength(PUBLISHED_FILES.length);
    expect(await read('run_capabilities.json')).toMatchObject({ diffStats: false, assignedEpics: false });
    await expect(gateFailures(outputPath)).resolves.toEqual([]);
  });

  it.each([
    'projectDetails',
    'GetMRActivity',
    'GetMRDetails',
    'IssueNotes',
    'EpicsAsAuthor',
    'EpicsAsWorkItemAssignee',
    'EpicInfo',
    'EpicNotes',
    'projectIssueEpic',
    'EpicHierarchy',
    'IssueToMRs',
    'IssueLinkedWorkItems',
  ])('finishes when %s answers with no project or group', async (operation) => {
    const { files, outputPath } = await run({ nullRoots: [operation] });

    expect(files).toHaveLength(PUBLISHED_FILES.length);
    await expect(gateFailures(outputPath)).resolves.toEqual([]);
  });
});

describe('a run whose processor fails', () => {
  it('writes none of that set, so a later build cannot read a short one as whole', async () => {
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    const failing: GitLabTransport = {
      ...double,
      gql: (query, variables, signal) =>
        query.includes('query IssuesAsAuthor')
          ? Promise.reject(new ApiRequestError('400 Bad Request', { status: 400 }))
          : double.gql(query, variables, signal),
    };
    const written: string[] = [];
    const sink: Sink = { write: async (name) => void written.push(name) };
    const config = testConfig({ instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year });
    const logger = silentLogger();

    await expect(
      new GitLabETL(new GitLabApiClient(logger, failing), logger, config, sink, asyncLocalScope()).run(),
    ).rejects.toThrow(/Failed to process issues/);
    expect(written).toContain('epics');
    expect(written).not.toContain('issues');
  });
});
