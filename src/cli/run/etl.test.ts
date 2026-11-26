import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { asyncLocalScope } from '../async_scope';
import { GitLabApiClient } from '../client';
import { Verdicts } from '../publishability/verdicts';
import { checkPublishedData, fromDirectory } from '../published_data';
import { PUBLISHED_FILES } from '../published_files';
import { testConfig } from '../testing/etl_harness';
import { failing } from '../testing/failing';
import { type DoubleOptions, gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '../testing/gitlab_double';
import { silentLogger } from '../testing/silent_logger';
import { WORLD, type World, type WorldEvent, type WorldMergeRequest } from '../testing/world';
import { GitLabETL } from './etl';
import type { Resuming } from './gathered';
import { ConsoleLogger } from './logger';
import { ApiRequestError } from './request_failure';
import { type Sink, toDirectory } from './sink';

const runAgainst = async (options: DoubleOptions, world?: World, resuming?: Resuming) => {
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
  const client = new GitLabApiClient(logger, gitlabDouble(options, world));

  const verdicts = new Verdicts(client, logger, config);

  await new GitLabETL(client, logger, config, toDirectory(outputPath), asyncLocalScope(), verdicts, resuming).run();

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

    expect(warnings).toHaveLength(2);
    expect(warnings.find((line) => line.includes('[Issues]'))).toContain(
      'Could not read 1 of the projects and groups this step asked for: 1 answered with no project or group',
    );
    expect(warnings.find((line) => line.includes('[Reviewed MRs]'))).toContain(
      'Could not read 1 of the projects and groups this step asked for: 1 answered with no project or group',
    );
  });

  it('says nothing of the kind when every project answers', async () => {
    const { warnings } = await run({});

    expect(warnings).toEqual([]);
  });

  it.each([
    ['/projects/:project', 'the project lookup every classification reaches'],
    ['/groups/:group', 'the group lookup'],
  ] as const)('finishes when %s is refused: %s', async (route, _what) => {
    const { files, outputPath } = await run({ refusedRoutes: [route] });

    expect(files).toHaveLength(PUBLISHED_FILES.length);
    await expect(gateFailures(outputPath)).resolves.toEqual([]);
  });

  it('finishes on a fine-grained token', async () => {
    const { files, outputPath, read } = await run({ ...NOTHING_FOREIGN_IS_READABLE, granularToken: true });

    expect(files).toHaveLength(PUBLISHED_FILES.length);
    expect(await read('run_capabilities.json')).toMatchObject({ diffStats: false, assignedEpics: false });
    await expect(gateFailures(outputPath)).resolves.toEqual([]);
  });

  it.each(['projectDetails', 'GetMRActivity', 'IssueNotes', 'EpicsAsAuthor', 'EpicsAsWorkItemAssignee', 'EpicDetails'])(
    'finishes when %s answers with no project or group',
    async (operation) => {
      const { files, outputPath } = await run({ nullRoots: [operation] });

      expect(files).toHaveLength(PUBLISHED_FILES.length);
      await expect(gateFailures(outputPath)).resolves.toEqual([]);
    },
  );
});

describe('the approvals a run reads onto the merge requests the reader reviewed', () => {
  const at = (day: string) => `${WORLD.year}-${day}T10:00:00Z`;
  const reviewed = (id: number, author = 'someone-else'): WorldMergeRequest => ({
    ...WORLD.openMergeRequest,
    gid: `gid://gitlab/MergeRequest/${id}`,
    iid: String(id),
    variant: 'Reviewed',
    author,
  });
  const approved = (target_id: number, created_at: string): WorldEvent => ({
    project: WORLD.openProject,
    action_name: 'approved',
    target_type: 'MergeRequest',
    target_id,
    created_at,
  });
  const world: World = {
    ...WORLD,
    mergeRequests: [WORLD.openMergeRequest, reviewed(71), reviewed(72), reviewed(73), reviewed(74, WORLD.username)],
    events: [
      approved(71, at('04-03')),
      approved(71, at('04-01')),
      approved(73, `${WORLD.year - 1}-12-31T10:00:00Z`),
      approved(74, at('04-01')),
    ],
  };
  const published = async (file: string, resuming?: Resuming) => {
    const { read, outputPath } = await runAgainst({}, world, resuming);
    const records = (await read(file)) as Record<string, Record<string, unknown>[]>;
    await rm(outputPath, { recursive: true, force: true });
    return records;
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('dates each by the reader’s latest approval in the year, and as unapproved one they wrote or never approved', async () => {
    const { publicMergeRequests } = await published('reviewed_merge_requests.json');

    expect(Object.fromEntries(publicMergeRequests.map((mr) => [mr.iid, mr]))).toMatchObject({
      71: { approvedAt: at('04-03') },
      72: { approvedAt: null },
      73: { approvedAt: null },
      74: { approvedAt: null },
    });
  });

  it('publishes no contribution’s target, only its project', async () => {
    const { publicContributions } = await published('contributions.json');

    expect(new Set(publicContributions.map((contribution) => Object.keys(contribution).join()))).toEqual(
      new Set(['createdAt,action,projectId,projectName,projectFullPath']),
    );
  });

  it('leaves them undated when it resumes with the contributions already held', async () => {
    const held = new Map([['contributions', { publicContributions: [], privateContributions: [] }]]);

    const { publicMergeRequests } = await published('reviewed_merge_requests.json', { held, finished: async () => {} });

    expect(publicMergeRequests.map((mr) => 'approvedAt' in mr)).toEqual([false, false, false, false]);
  });
});

describe('a run whose processor fails', () => {
  it('writes none of that set, so a later build cannot read a short one as whole', async () => {
    const refused = new ApiRequestError('400 Bad Request', { status: 400 });
    const transport = failing(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), (operation) =>
      operation === 'IssuesAsAuthor' ? refused : undefined,
    );
    const written: string[] = [];
    const sink: Sink = { write: async (name) => void written.push(name) };
    const config = testConfig({ instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year });
    const logger = silentLogger();
    const client = new GitLabApiClient(logger, transport);

    await expect(
      new GitLabETL(client, logger, config, sink, asyncLocalScope(), new Verdicts(client, logger, config)).run(),
    ).rejects.toThrow(/Failed to process issues/);
    expect(written).toContain('epics');
    expect(written).not.toContain('issues');
  });
});
