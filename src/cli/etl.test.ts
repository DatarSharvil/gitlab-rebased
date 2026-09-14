import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient } from './client';
import { GitLabETL } from './etl';
import { Logger } from './logger';
import { checkPublishedData, PUBLISHED_FILES } from './published_data';
import { testConfig } from './testing/etl_harness';
import { type DoubleOptions, gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from './testing/gitlab_double';
import { WORLD } from './testing/world';

/**
 * The whole pipeline, against a GitLab that refuses everything the subject is not a member of.
 * Nothing smaller can stand in for it: the processors hand data to each other on disk, and the
 * generated corpus executes no processor at all — `tmp/published/*.json` is evidence about the
 * schemas, and never about what a transform does with a refusal.
 */
const runAgainst = async (options: DoubleOptions) => {
  const outputPath = await mkdtemp(join(tmpdir(), 'rebased-etl-'));
  const printed: string[] = [];
  const capture = (line: string) => {
    printed.push(line);
  };
  vi.spyOn(console, 'log').mockImplementation(capture);
  vi.spyOn(console, 'error').mockImplementation(capture);

  const config = testConfig({
    outputPath,
    instanceUrl: WORLD.instanceUrl,
    username: WORLD.username,
    year: WORLD.year,
  });
  const logger = new Logger();
  const client = new GitLabApiClient(config.token, config.instanceUrl, logger, gitlabDouble(options));

  await new GitLabETL(client, logger, config).run();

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

/** Asserted against `[]` rather than against the flag, so a failure names the file it was in. */
const gateFailures = async (outputPath: string) => {
  const parse = await checkPublishedData(outputPath);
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

  it('finishes, and writes every file the site is built from', async () => {
    const { files } = await run();

    expect(files.sort()).toEqual(PUBLISHED_FILES.map((file) => `${file}.json`).sort());
  });

  // The gate the build itself runs. A run that completes and writes something the site cannot
  // parse has moved the failure rather than fixed it.
  it('writes output the published-data gate accepts', async () => {
    const { outputPath } = await run();

    await expect(gateFailures(outputPath)).resolves.toEqual([]);
  });

  /**
   * The one fallback on this path where the wrong choice is a disclosure rather than a gap: the
   * merge request the subject reviewed is in a fork it cannot read, so nothing about that project
   * may reach a published file.
   */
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

  /**
   * Turning a crash into a partial is only half the job: a report that is short and says nothing
   * is the failure this class arrives as. The counts are asserted rather than merely emitted —
   * a number nobody checks is a document that decays.
   */
  it('says in the log what each step could not read, and how much', async () => {
    const { warnings } = await run();

    // Groups, issues, the reviewed merge request and the graph. The other five reached
    // everything they asked for and say nothing.
    expect(warnings).toHaveLength(4);
    // The pipelines walk, the label batch and the project lookup that refused. A merge request
    // whose project the run cannot read is redacted on that fact, so the group behind it is never
    // asked for — and neither its comments nor its commits are walked for a record that publishes
    // nothing either walk fills.
    expect(warnings.find((line) => line.includes('[Reviewed MRs]'))).toContain(
      'Could not read 3 of the projects and groups this step asked for: 1 refused',
    );
    expect(warnings.find((line) => line.includes('[Reviewed MRs]'))).toContain('2 answered with no project or group');
    expect(warnings.find((line) => line.includes('[Groups]'))).toContain('1 refused');
  });

  it('says nothing of the kind when every project answers', async () => {
    const { warnings } = await run({});

    expect(warnings).toEqual([]);
  });

  /**
   * Each of the five REST routes the CLI sends, refused on its own. A run that survives all of
   * them together could still be surviving by never reaching four of them.
   *
   * Which is why the link list carries the token class it is reached on: a legacy token asks a
   * whole project's issues at once and never sends the route at all, so refusing it under one
   * would be a case that passes by never arriving.
   */
  it.each([
    ['/projects/:project', 'the project lookup every classification reaches', {}],
    ['/groups/:group', 'the group lookup', {}],
    ['/projects/:project/pipelines/:pipeline/jobs', 'the pipeline job list', {}],
    ['/projects/:project/issues/:issue/links', 'the link list a fine-grained token is left with', { granularToken: true }], // prettier-ignore
    ['/projects/:project/merge_requests/:mergeRequest/related_issues', 'a merge request\u2019s related issues', {}],
  ] satisfies [string, string, DoubleOptions][])('finishes when %s is refused: %s', async (route, _what, options) => {
    const { files, outputPath } = await run({ ...options, refusedRoutes: [route] });

    expect(files).toHaveLength(PUBLISHED_FILES.length);
    await expect(gateFailures(outputPath)).resolves.toEqual([]);
  });

  // Every decision the token's class turns, taken the other way at once. Three queries change and
  // the site is built from what it publishes just the same.
  it('finishes on a fine-grained token', async () => {
    const { files, outputPath } = await run({ ...NOTHING_FOREIGN_IS_READABLE, granularToken: true });

    expect(files).toHaveLength(PUBLISHED_FILES.length);
    await expect(gateFailures(outputPath)).resolves.toEqual([]);
  });

  /**
   * And each GraphQL root that resolves `null` for a project or group the token may not read.
   * This is the half that carries no error at all, so no `catch` anywhere can stand in for it.
   */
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
