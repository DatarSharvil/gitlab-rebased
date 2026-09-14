import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { GitLabApiClient } from '../client';
import type { ETLProcessorOptions } from '../etl_processor';
import { errorChain } from '../logger';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import { ApiRequestError, requestFailure } from '../request_failure';
import { collectStrings } from '../testing/collect_strings';
import { onePage, pagesOf, withinBound } from '../testing/connections';
import { permissiveDependencies, withoutRetryBackoff } from '../testing/etl_harness';
import { clientErrorFrom } from '../testing/graphql_responses';
import {
  MergeRequestETLProcessor,
  type mergeRequestsSchema,
  privateMergeRequestSchema,
  publicMergeRequestSchema,
} from './merge_request_etl';
import {
  type AdditionalMRInfo,
  additionalMRInfoQuery,
  type MergeRequest,
  mergeRequestActivityQuery,
  mergeRequestsQuery,
} from './merge_request_fetch';
import { AUTHORED_MRS, MERGE_REQUEST_VARIANTS, type MergeRequestVariant } from './merge_request_variants';

class TestableMergeRequestETLProcessor extends MergeRequestETLProcessor {
  constructor(options: ETLProcessorOptions & { capabilities: RunCapabilities }) {
    super({ ...options, variant: AUTHORED_MRS });
  }

  runTransform(data: { mergeRequests: MergeRequest[]; additionalInfo: Map<string, AdditionalMRInfo> }) {
    return this.transform(data);
  }

  runValidate(data: z.infer<typeof mergeRequestsSchema>) {
    return this.validate(data);
  }

  runExtract() {
    return this.extract();
  }
}

const aMergeRequest = (overrides: Partial<MergeRequest> = {}): MergeRequest => ({
  id: 'gid://gitlab/MergeRequest/100',
  iid: '1',
  title: 'An ordinary merge request title',
  webUrl: 'https://gitlab.example.com/open-group/open-project/-/merge_requests/1',
  createdAt: '2026-03-01T00:00:00Z',
  mergedAt: '2026-03-02T00:00:00Z',
  diffStats: [],
  project: {
    name: 'Open Project',
    visibility: 'public',
    fullPath: 'open-group/open-project',
    id: 'gid://gitlab/Project/1',
  },
  author: { username: 'author' },
  reviewers: withinBound([]),
  commitCount: 0,
  notes: { nodes: [] },
  commits: { nodes: [] },
  pipelines: { nodes: [] },
  ...overrides,
});

const aPublishedPublicMergeRequest = (): z.infer<typeof publicMergeRequestSchema> => ({
  mrId: 'gid://gitlab/MergeRequest/100',
  projectId: 'gid://gitlab/Project/1',
  private: false,
  projectVisibility: 'public',
  createdAt: '2026-03-01T00:00:00Z',
  mergedAt: '2026-03-02T00:00:00Z',
  milestone: null,
  mergeDurationSeconds: 0,
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  commitCount: 0,
  fileTypeCounts: [],
  commentCounts: [],
  commitCounts: [],
  pipelineCount: 0,
  jobCount: 0,
  pipelineDuration: 0,
  jobDuration: 0,
  jobStatusCounts: [],
  iid: '1',
  mrType: 'Authored',
  projectGroupFullPath: null,
  title: 'An ordinary merge request title',
  webUrl: 'https://gitlab.example.com/open-group/open-project/-/merge_requests/1',
  projectName: 'Open Project',
  projectFullPath: 'open-group/open-project',
  diffStats: [],
  authorUsername: 'author',
  reviewerUsernames: [],
  labels: [],
});

const transform = (
  mergeRequests: MergeRequest[],
  dependencies = permissiveDependencies(),
  additionalInfo: Map<string, AdditionalMRInfo> = new Map(),
): Promise<z.infer<typeof mergeRequestsSchema>> => {
  const processor = new TestableMergeRequestETLProcessor(dependencies);
  return processor.runTransform({
    mergeRequests,
    additionalInfo,
  });
};

// What `process()` runs: transform, then validate. A schema guard is only worth what the caller
// that reaches it is worth.
const publish = async (mergeRequests: MergeRequest[]): Promise<z.infer<typeof mergeRequestsSchema>> => {
  const processor = new TestableMergeRequestETLProcessor(permissiveDependencies());
  return processor.runValidate(await processor.runTransform({ mergeRequests, additionalInfo: new Map() }));
};

describe('publicMergeRequestSchema', () => {
  it('accepts a record the classifier cleared', () => {
    expect(publicMergeRequestSchema.safeParse(aPublishedPublicMergeRequest()).success).toBe(true);
  });

  it('rejects a record the classifier marked private', () => {
    expect(publicMergeRequestSchema.safeParse({ ...aPublishedPublicMergeRequest(), private: true }).success).toBe(
      false,
    );
  });
});

describe('MergeRequestETLProcessor.transform', () => {
  it('publishes an ordinary merge request from a public project', async () => {
    const { publicMergeRequests, privateMergeRequests } = await transform([aMergeRequest()]);

    expect(privateMergeRequests).toHaveLength(0);
    expect(publicMergeRequests).toHaveLength(1);
    expect(publicMergeRequests[0].title).toBe('An ordinary merge request title');
  });

  it('redacts a merge request whose project is not public', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: false,
      mrsPublic: false,
      issuesPublic: false,
    });

    const restricted = aMergeRequest({
      title: 'A restricted merge request title',
      webUrl: 'https://gitlab.example.com/closed-group/closed-project/-/merge_requests/1',
    });

    const { publicMergeRequests, privateMergeRequests } = await transform([restricted], dependencies);

    expect(publicMergeRequests).toHaveLength(0);
    expect(privateMergeRequests).toHaveLength(1);

    const published = collectStrings(publicMergeRequests);
    expect(published).not.toContain('A restricted merge request title');
    expect(published).not.toContain('https://gitlab.example.com/closed-group/closed-project/-/merge_requests/1');
  });

  it('redacts a merge request whose project has merge requests disabled', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: true,
      mrsPublic: false,
      issuesPublic: true,
    });

    const { publicMergeRequests, privateMergeRequests } = await transform([aMergeRequest()], dependencies);

    expect(publicMergeRequests).toHaveLength(0);
    expect(privateMergeRequests).toHaveLength(1);
  });

  it('redacts a merge request whose group is not visible', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.groupInfoClient, 'isGroupVisible').mockResolvedValue({
      isVisible: false,
      reason: 'Group is not public',
    });

    const inClosedGroup = aMergeRequest({
      project: {
        name: 'Open Project',
        visibility: 'public',
        fullPath: 'closed-group/open-project',
        id: 'gid://gitlab/Project/1',
        group: { fullPath: 'closed-group', id: 'gid://gitlab/Group/1', visibility: 'private' },
      },
    });

    const { publicMergeRequests, privateMergeRequests } = await transform([inClosedGroup], dependencies);

    expect(publicMergeRequests).toHaveLength(0);
    expect(privateMergeRequests).toHaveLength(1);
  });

  // The shape a classifier bug takes: the raw response contradicts the verdict.
  it('redacts one whose project is not public, even when the classifier says it is', async () => {
    const dependencies = permissiveDependencies();
    const inPrivateProject = aMergeRequest({
      project: {
        name: 'Closed Project',
        visibility: 'private',
        fullPath: 'open-group/closed-project',
        id: 'gid://gitlab/Project/1',
        group: { fullPath: 'open-group', id: 'gid://gitlab/Group/1', visibility: 'public' },
      },
    });

    const { publicMergeRequests, privateMergeRequests } = await transform([inPrivateProject], dependencies);

    expect(publicMergeRequests).toHaveLength(0);
    expect(privateMergeRequests).toHaveLength(1);
    expect(collectStrings(privateMergeRequests)).not.toContain('open-group/closed-project');
  });

  it('records that a redacted merge request had a milestone without naming it', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: false,
      mrsPublic: false,
      issuesPublic: false,
    });

    const additionalInfo = new Map<string, AdditionalMRInfo>([
      ['open-group/open-project:1', { labels: withinBound([]), milestone: { title: '16.11 — Acquisition' } }],
    ]);

    const { privateMergeRequests } = await transform([aMergeRequest()], dependencies, additionalInfo);

    expect(privateMergeRequests[0].milestone).toBe(PRIVATE_MILESTONE);
    expect(collectStrings(privateMergeRequests)).not.toContain('16.11 — Acquisition');
  });

  it('reports no milestone on a redacted merge request that had none', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: false,
      mrsPublic: false,
      issuesPublic: false,
    });

    const additionalInfo = new Map<string, AdditionalMRInfo>([
      ['open-group/open-project:1', { labels: withinBound([]) }],
    ]);

    const { privateMergeRequests } = await transform([aMergeRequest()], dependencies, additionalInfo);

    expect(privateMergeRequests[0].milestone).toBeNull();
  });

  // A project the run cannot read answers the commits walk with `project: null`, and those are the
  // same projects that get redacted: a count taken off that walk read zero for all of them.
  it('counts a redacted merge request\u2019s commits, which were never walked', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: false,
      mrsPublic: false,
      issuesPublic: false,
    });

    const restricted = aMergeRequest({ commitCount: 7, commits: { nodes: [] } });

    const { privateMergeRequests } = await transform([restricted], dependencies);

    expect(privateMergeRequests[0].commitCount).toBe(7);
  });

  // Every `Int` on the type is nullable, and a run that failed the whole gather over one is worse
  // than one that publishes the zero commits GitLab is saying it has.
  it('publishes no commits for one the API gives no count for', async () => {
    const { publicMergeRequests } = await transform([aMergeRequest({ commitCount: null })]);

    expect(publicMergeRequests[0].commitCount).toBe(0);
  });

  it('itemises a published record\u2019s comments and commits by who made them', async () => {
    const busy = aMergeRequest({
      notes: {
        nodes: [
          { internal: false, author: { username: 'one', name: 'One' } },
          { internal: false, author: { username: 'one', name: 'One' } },
          { internal: false, author: { username: 'two', name: 'Two' } },
          { internal: true, author: { username: 'a-member', name: 'A Member' } },
          { internal: false, author: undefined },
        ],
      },
      commits: { nodes: [{ author: { username: 'one' } }, { author: { username: 'two' } }] },
    });

    const { publicMergeRequests } = await transform([busy]);
    const [mr] = publicMergeRequests;

    expect(mr.commentCounts).toEqual([
      { author: 'one', numberOfComments: 2 },
      { author: 'two', numberOfComments: 1 },
      { author: 'unknown', numberOfComments: 1 },
    ]);
    expect(mr.commitCounts).toEqual([
      { author: 'one', numberOfCommits: 1 },
      { author: 'two', numberOfCommits: 1 },
    ]);
  });

  // The merge request carries its own commit total, so the walk beside it is only ever asked who
  // made them. Taking the count off that walk is what made it one every record had to pay for.
  it('takes the commit count off the merge request rather than off the walk', async () => {
    const { publicMergeRequests } = await transform([aMergeRequest({ commitCount: 21, commits: { nodes: [] } })]);

    expect(publicMergeRequests[0].commitCount).toBe(21);
  });

  it('leaves a member-only note out of a published record entirely', async () => {
    const discussed = aMergeRequest({
      notes: {
        nodes: [
          { internal: false, author: { username: 'a-public-commenter', name: 'A Public Commenter' } },
          { internal: true, author: { username: 'a-member', name: 'A Member' } },
        ],
      },
    });

    const { publicMergeRequests } = await transform([discussed]);
    const [mr] = publicMergeRequests;

    expect(mr.commentCounts).toEqual([{ author: 'a-public-commenter', numberOfComments: 1 }]);
    expect(collectStrings(publicMergeRequests)).not.toContain('a-member');
  });

  it('produces output the public schema accepts', async () => {
    const { publicMergeRequests } = await transform([aMergeRequest()]);

    for (const mergeRequest of publicMergeRequests) {
      expect(publicMergeRequestSchema.safeParse(mergeRequest).success).toBe(true);
    }
  });

  // The redacted branch is built by spreading a shared object, and TypeScript runs no
  // excess-property check through a spread. A key the redacted schema does not declare
  // reaches this record with `compile:cli` green, and its `satisfies` cannot see it. So the
  // fixture fills every field the builder leaves empty: a key written only where one of them
  // is populated is invisible here otherwise.
  it('produces redacted output the redacted schema accepts', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: false,
      mrsPublic: false,
      issuesPublic: false,
    });

    const populated = aMergeRequest({
      diffStats: [{ path: 'src/a.ts', additions: 3, deletions: 1 }],
      reviewers: withinBound([{ username: 'a-reviewer' }]),
      notes: { nodes: [{ internal: false, author: { username: 'a-commenter', name: 'A Commenter' } }] },
      commits: { nodes: [{ author: { username: 'a-committer' } }] },
      pipelines: {
        nodes: [
          {
            id: 'gid://gitlab/Ci::Pipeline/1',
            project: { fullPath: 'open-group/open-project' },
            duration: 60,
            coverage: 90,
            jobs: { nodes: [{ duration: 30, status: 'success' }] },
          },
        ],
      },
    });
    const additionalInfo = new Map([
      [
        'open-group/open-project:1',
        { labels: withinBound([{ title: 'a-label', color: '#000000' }]), milestone: { title: 'A milestone title' } },
      ],
    ]);

    const { privateMergeRequests } = await transform([populated], dependencies, additionalInfo);

    expect(privateMergeRequests).toHaveLength(1);
    for (const mergeRequest of privateMergeRequests) {
      expect(privateMergeRequestSchema.safeParse(mergeRequest).error?.issues ?? []).toEqual([]);
    }
  });

  it('asks the API which notes are internal', () => {
    expect(mergeRequestActivityQuery).toMatch(/\binternal\b/);
  });
});

const emptyConnection = onePage([]);

/**
 * 100 / 100 / 97, the shape #46 measured: a year of merge requests that the unpaginated query
 * answered with 100 records, HTTP 200 and no error.
 */
const mergeRequestPages = (sizes: number[]) => {
  let next = 1;
  const nodes = (size: number) =>
    Array.from({ length: size }, () => aMergeRequest({ id: `gid://gitlab/MergeRequest/${next++}`, iid: String(next) }));

  return pagesOf(sizes.map(nodes));
};

const LIST_QUERY = mergeRequestsQuery(AUTHORED_MRS, EVERY_CAPABILITY);

const extractWith = (sizes: number[], activityFailure?: unknown) => {
  const pages = mergeRequestPages(sizes);
  const dependencies = permissiveDependencies();
  let listRequests = 0;

  const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
    gql: <T>(query: string): Promise<T> => {
      if (query === LIST_QUERY) {
        return Promise.resolve({ user: { authoredMergeRequests: pages[listRequests++] } } as T);
      }
      if (query === additionalMRInfoQuery) {
        return Promise.resolve({ project: { mergeRequests: { nodes: [] } } } as T);
      }
      if (activityFailure !== undefined && query === mergeRequestActivityQuery) {
        return Promise.reject(activityFailure);
      }
      return Promise.resolve({
        project: { mergeRequest: { notes: emptyConnection, commits: emptyConnection, pipelines: emptyConnection } },
      } as T);
    },
    rest: () => Promise.reject(new Error('no REST call expected')),
  });

  return new TestableMergeRequestETLProcessor({ ...dependencies, client }).runExtract();
};

/**
 * Every request a run made over one merge request its verdict decides about, apart from the two it
 * makes over the whole list. The document is reported beside the variables, so a run that reached
 * the per-record connections some other way is one request off rather than one unexamined.
 */
const perRecordRequestsWhen = async (
  projectPublic: boolean,
): Promise<{ query: string; variables: Record<string, unknown> }[]> => {
  const dependencies = permissiveDependencies();
  vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
    projectPublic,
    mrsPublic: projectPublic,
    issuesPublic: projectPublic,
  });

  const perRecord: { query: string; variables: Record<string, unknown> }[] = [];
  const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
    gql: <T>(query: string, variables: Record<string, unknown>): Promise<T> => {
      if (query === LIST_QUERY) {
        return Promise.resolve({ user: { authoredMergeRequests: mergeRequestPages([1])[0] } } as T);
      }
      if (query === additionalMRInfoQuery) {
        return Promise.resolve({ project: { mergeRequests: { nodes: [] } } } as T);
      }
      perRecord.push({ query, variables });
      return Promise.resolve({
        project: { mergeRequest: { notes: emptyConnection, commits: emptyConnection, pipelines: emptyConnection } },
      } as T);
    },
    rest: () => Promise.reject(new Error('no REST call expected')),
  });

  await new TestableMergeRequestETLProcessor({ ...dependencies, client }).process(undefined);

  return perRecord;
};

/**
 * One request per merge request, whatever the verdict, and the verdict decides what that request
 * selects rather than whether it is made. A redacted merge request publishes its pipeline totals
 * and nothing else these connections fill.
 */
describe('what a merge request is worth fetching', () => {
  it('takes the comments, the commits and the pipelines of one it will publish in one request', async () => {
    const [request, ...rest] = await perRecordRequestsWhen(true);

    expect(rest).toEqual([]);
    expect(request.query).toBe(mergeRequestActivityQuery);
    expect(request.variables).toMatchObject({ withNotes: true, withCommits: true, withPipelines: true });
  });

  it('leaves the comments and the commits of one the verdict has redacted off that same request', async () => {
    const [request, ...rest] = await perRecordRequestsWhen(false);

    expect(rest).toEqual([]);
    expect(request.query).toBe(mergeRequestActivityQuery);
    expect(request.variables).toMatchObject({ withNotes: false, withCommits: false, withPipelines: true });
  });
});

describe('fetching merge requests', () => {
  it('collects every page, not just the first', async () => {
    const { mergeRequests } = await extractWith([100, 100, 97]);

    expect(mergeRequests).toHaveLength(297);
    expect(new Set(mergeRequests.map((mr) => mr.id)).size).toBe(297);
  });

  it('collects a single short page without asking for another', async () => {
    const { mergeRequests } = await extractWith([41]);

    expect(mergeRequests).toHaveLength(41);
  });
});

/**
 * The three fields of a variant are read in three different places — the connection by the query
 * builder, the type by the transform, the file by the load — so a record that names one variant's
 * connection under another's file publishes the wrong merge requests under a name the site trusts.
 * Every other test here runs the authored variant alone and would not see it.
 */
describe('each merge request variant', () => {
  const cleaning: string[] = [];

  afterEach(async () => {
    await Promise.all(cleaning.splice(0).map((path) => rm(path, { recursive: true, force: true })));
  });

  const publishVariant = async (variant: MergeRequestVariant) => {
    const outputPath = await mkdtemp(join(tmpdir(), 'rebased-mrs-'));
    cleaning.push(outputPath);

    const dependencies = permissiveDependencies({ outputPath });
    const listQuery = mergeRequestsQuery(variant, dependencies.capabilities);

    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
      gql: <T>(query: string): Promise<T> => {
        if (query === listQuery) {
          return Promise.resolve({ user: { [variant.connection]: mergeRequestPages([1])[0] } } as T);
        }
        if (query === additionalMRInfoQuery) {
          return Promise.resolve({ project: { mergeRequests: { nodes: [] } } } as T);
        }
        return Promise.resolve({
          project: { mergeRequest: { notes: emptyConnection, commits: emptyConnection, pipelines: emptyConnection } },
        } as T);
      },
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    const published = await new MergeRequestETLProcessor({
      ...dependencies,
      client,
      saveToDisk: true,
      variant,
    }).process(undefined);

    return { published, files: await readdir(outputPath) };
  };

  it.each(MERGE_REQUEST_VARIANTS)('publishes $file from $connection, stamped $mrType', async (variant) => {
    const { published, files } = await publishVariant(variant);

    expect(files).toEqual([`${variant.file}.json`]);
    expect(published.publicMergeRequests.map((mr) => mr.mrType)).toEqual([variant.mrType]);
  });
});

const extractWithJobsFrom = async (respond: (url: string) => Promise<unknown>, pipelineIds: number[] = [7]) => {
  const dependencies = permissiveDependencies();
  const warnings: string[] = [];
  vi.spyOn(dependencies.logger, 'warning').mockImplementation((message: string) => {
    warnings.push(message);
  });

  const pipelines = pipelineIds.map((id) => ({
    id: `gid://gitlab/Ci::Pipeline/${id}`,
    project: { fullPath: 'open-group/open-project' },
    duration: 60,
    coverage: 90,
  }));

  const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
    gql: <T>(query: string): Promise<T> => {
      if (query === LIST_QUERY) {
        return Promise.resolve({ user: { authoredMergeRequests: mergeRequestPages([1])[0] } } as T);
      }
      if (query === additionalMRInfoQuery) {
        return Promise.resolve({ project: { mergeRequests: { nodes: [] } } } as T);
      }
      return Promise.resolve({
        project: {
          mergeRequest: { notes: emptyConnection, commits: emptyConnection, pipelines: onePage(pipelines) },
        },
      } as T);
    },
    rest: <T>(url: string): Promise<T> => respond(url) as Promise<T>,
  });

  const { mergeRequests } = await new TestableMergeRequestETLProcessor({ ...dependencies, client }).runExtract();

  return { pipelines: mergeRequests[0].pipelines?.nodes ?? [], warnings };
};

const extractWithJobPages = (jobPageSizes: number[]) => {
  const jobUrls: string[] = [];

  return extractWithJobsFrom((url) => {
    jobUrls.push(url);
    const page = Number(new URL(url).searchParams.get('page'));
    const size = jobPageSizes[page - 1] ?? 0;
    return Promise.resolve(Array.from({ length: size }, () => ({ duration: 1, status: 'success' })));
  }).then(({ pipelines }) => ({ jobs: pipelines[0].jobs.nodes, jobUrls }));
};

const extractWithJobsRefused = (status: number, pipelineIds: number[] = [7]) =>
  extractWithJobsFrom(
    () => Promise.reject(new ApiRequestError(`Failed to fetch REST API: ${status}`, { status })),
    pipelineIds,
  );

/**
 * The `jobs` connection this replaced took GitLab's default hundred with no cursor, and a real
 * pipeline was measured at 322, so every job past the hundredth was missing from these figures.
 * A short page is the only thing that ends the walk.
 */
describe('fetching a pipeline\u2019s jobs', () => {
  it('collects every page, not just the first', async () => {
    const { jobs, jobUrls } = await extractWithJobPages([100, 100, 41]);

    expect(jobs).toHaveLength(241);
    expect(jobUrls).toHaveLength(3);
  });

  it('stops on a short page without asking for another', async () => {
    const { jobs, jobUrls } = await extractWithJobPages([41]);

    expect(jobs).toHaveLength(41);
    expect(jobUrls).toHaveLength(1);
  });

  // A server that never returns a short page would otherwise be walked forever, one request at a
  // time, with nothing in the log to say so.
  it('gives up rather than walking a page that is always full', async () => {
    const error = await extractWithJobPages(Array.from({ length: 200 }, () => 100)).then(
      () => null,
      (thrown: unknown) => thrown,
    );

    expect(error).toBeInstanceOf(Error);
    expect(errorChain(error).join('\n')).toMatch(/without a short page/);
  });

  it('asks for a full page each time, so the page size and the terminator agree', async () => {
    const { jobUrls } = await extractWithJobPages([100, 1]);

    expect(jobUrls.map((url) => new URL(url).searchParams.get('per_page'))).toEqual(['100', '100']);
    expect(jobUrls.map((url) => new URL(url).searchParams.get('page'))).toEqual(['1', '2']);
  });
});

/**
 * Two refusals, one disposition. A project that hides its job logs answers 404; a fine-grained
 * token is refused with 403 on any project its owner is not a member of, `read_pipeline_job`
 * being enabled by no policy rule and no role. Either way the pipeline still counts and losing
 * the whole run over it costs far more than the jobs do.
 */
describe('when a pipeline refuses its job list', () => {
  it.each([403, 404])('finishes the run with no jobs for that pipeline, on a %i', async (status) => {
    const { pipelines } = await extractWithJobsRefused(status);

    expect(pipelines).toHaveLength(1);
    expect(pipelines[0].jobs.nodes).toEqual([]);
    expect(pipelines[0].duration).toBe(60);
  });

  it.each([500, 401])('still fails the run on a %i, which is neither', async (status) => {
    const error = await withoutRetryBackoff(() =>
      extractWithJobsRefused(status).then(
        () => null,
        (thrown: unknown) => thrown,
      ),
    );

    expect(error).toBeInstanceOf(Error);
    expect(errorChain(error).join('\n')).toMatch(new RegExp(`Failed to fetch REST API: ${status}`));
  });

  // The page cannot say this: `GitLabCIStats.vue` gets no capability record, and the pipeline
  // totals beside the short job total are GraphQL's and stay complete.
  it('says in the log how many pipelines were refused, and that the token is why', async () => {
    const { warnings } = await extractWithJobsRefused(403, [7, 8, 9]);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/\b3\b.*pipeline/);
    expect(warnings[0]).toMatch(/fine-grained token/);
  });

  it('counts only what was refused, not what the project withheld', async () => {
    const { warnings } = await extractWithJobsRefused(404, [7, 8, 9]);

    expect(warnings).toEqual([]);
  });

  it('says nothing when every pipeline answered', async () => {
    const { warnings } = await extractWithJobsFrom(() => Promise.resolve([{ duration: 1, status: 'success' }]));

    expect(warnings).toEqual([]);
  });
});

/**
 * Three queries could fail one at a time; one query fails whole. The shape that decides what that
 * means is GitLab's answer to a field that raised beside fields that resolved — HTTP 200 carrying
 * `data` for the parts that answered and `errors` for the part that did not — because that is the
 * only way a merged query can half-succeed, and the two halves arrive together.
 *
 * `graphql-request` refuses such a response outright, and this is where the project agrees with it:
 * the run fails. Reading the `data` beside the `errors` would publish a merge request counted from
 * the connections that answered, with the one that raised silently at zero, and no run that
 * followed would be able to tell that from a merge request with nothing to count.
 */
describe('when part of the merged query fails', () => {
  const partlyRaised = (part: 'notes' | 'commits' | 'pipelines') => {
    const resolved = { notes: emptyConnection, commits: emptyConnection, pipelines: emptyConnection, [part]: null };
    const data = { project: { mergeRequest: resolved } };
    const errors = [
      {
        message:
          "The resource that you are attempting to access does not exist or you don't have permission to perform this action",
        path: ['project', 'mergeRequest', part],
      },
    ];

    return requestFailure({ gql: clientErrorFrom({ status: 200, data, errors, body: JSON.stringify({ data, errors }) }) }); // prettier-ignore
  };

  const failureFrom = (rejection: unknown): Promise<unknown> =>
    extractWith([1], rejection).then(
      () => null,
      (thrown: unknown) => thrown,
    );

  it.each(['notes', 'commits', 'pipelines'] as const)(
    'fails the run when the %s part raised and the other two resolved',
    async (part) => {
      const error = await failureFrom(await partlyRaised(part));

      expect(error).toBeInstanceOf(Error);
      expect(errorChain(error).join('\n')).toMatch(/does not exist or you don't have permission/);
    },
  );

  it('names the merged operation, so a failure says which request the run lost', async () => {
    const error = await failureFrom(await partlyRaised('pipelines'));

    expect(errorChain(error).join('\n')).toMatch(/GQL \(GetMRActivity\)/);
  });

  it('fails the run on a refusal of the whole request, as each of the three did on its own', async () => {
    const error = await failureFrom(new ApiRequestError('403 Forbidden', { status: 403 }));

    expect(error).toBeInstanceOf(Error);
    expect(errorChain(error).join('\n')).toMatch(/403 Forbidden/);
  });
});

/**
 * The other half of one refusal, and the dangerous half: a project outside the token's reach
 * answers `403` over REST and a clean `200` carrying `"project": null` over GraphQL. There is no
 * error to catch, `responseStatus` has nothing to read, and every one of these paths used to be
 * dereferenced straight through into a bare `TypeError`.
 */
describe('when a project answers with no project at all', () => {
  const processWithNullProject = async () => {
    const dependencies = permissiveDependencies();
    const warnings: string[] = [];
    vi.spyOn(dependencies.logger, 'warning').mockImplementation((message: string) => {
      warnings.push(message);
    });

    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
      gql: <T>(query: string): Promise<T> => {
        if (query === LIST_QUERY) {
          return Promise.resolve({ user: { authoredMergeRequests: mergeRequestPages([1])[0] } } as T);
        }
        return Promise.resolve({ project: null } as T);
      },
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    const published = await new TestableMergeRequestETLProcessor({ ...dependencies, client }).process(undefined);
    return { published, warnings };
  };

  it('finishes the run and publishes the merge request the list did answer for', async () => {
    const { published } = await processWithNullProject();

    expect(published.publicMergeRequests).toHaveLength(1);
    expect(published.publicMergeRequests[0]).toMatchObject({
      commitCount: 0,
      pipelineCount: 0,
      jobCount: 0,
    });
  });

  it('publishes no label or milestone from a lookup that did not answer', async () => {
    const { published } = await processWithNullProject();

    expect(published.publicMergeRequests[0].labels).toBeUndefined();
    expect(published.publicMergeRequests[0].milestone).toBeUndefined();
  });

  // Two lookups per merge request go through a nullable project root — the merged query over its
  // three connections, and the label batch — and a count is the one thing the per-request log
  // lines cannot give. It was four before the three became one, so this counts records rather
  // than connections: one unreadable merge request is one refusal.
  it('says in the log how many lookups answered with nothing', async () => {
    const { warnings } = await processWithNullProject();

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('Could not read 2');
    expect(warnings[0]).toContain('2 answered with no project or group');
  });

  it('says nothing when every project answered', async () => {
    const dependencies = permissiveDependencies();
    const warnings: string[] = [];
    vi.spyOn(dependencies.logger, 'warning').mockImplementation((message: string) => {
      warnings.push(message);
    });

    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
      gql: <T>(query: string): Promise<T> => {
        if (query === LIST_QUERY) {
          return Promise.resolve({ user: { authoredMergeRequests: mergeRequestPages([1])[0] } } as T);
        }
        if (query === additionalMRInfoQuery) {
          return Promise.resolve({ project: { mergeRequests: { nodes: [] } } } as T);
        }
        return Promise.resolve({
          project: { mergeRequest: { notes: emptyConnection, commits: emptyConnection, pipelines: emptyConnection } },
        } as T);
      },
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    await new TestableMergeRequestETLProcessor({ ...dependencies, client }).process(undefined);

    expect(warnings).toEqual([]);
  });
});

describe('privateMergeRequestSchema', () => {
  const aRedactedMergeRequest = () => ({
    mrId: 'gid://gitlab/MergeRequest/100',
    projectId: 'gid://gitlab/Project/1',
    private: true as const,
    createdAt: '2026-03-01T00:00:00Z',
    mergedAt: '2026-03-02T00:00:00Z',
    mergeDurationSeconds: 0,
    totalLinesAdded: 0,
    totalLinesDeleted: 0,
    commitCount: 0,
    pipelineCount: 0,
    jobCount: 0,
    pipelineDuration: 0,
    jobDuration: 0,
    jobStatusCounts: [],
    milestone: null,
  });

  it('accepts the shape the processor builds', () => {
    expect(privateMergeRequestSchema.safeParse(aRedactedMergeRequest()).success).toBe(true);
  });

  // The field is declared on both schemas, so the pair's own difference says nothing about it and
  // `published_data.test.ts` does not reach it. What is narrowed here is the value, not the key.
  it('carries whether there was a milestone, never which one', () => {
    expect(
      privateMergeRequestSchema.safeParse({ ...aRedactedMergeRequest(), milestone: PRIVATE_MILESTONE }).success,
    ).toBe(true);
    expect(privateMergeRequestSchema.safeParse({ ...aRedactedMergeRequest(), milestone: undefined }).success).toBe(
      false,
    );
    expect(
      privateMergeRequestSchema.safeParse({ ...aRedactedMergeRequest(), milestone: '16.11 — Acquisition' }).success,
    ).toBe(false);
  });
});

describe('MergeRequestETLProcessor.validate', () => {
  it('coerces a webUrl that is not an http(s) URL to an empty string', async () => {
    const { publicMergeRequests } = await publish([aMergeRequest({ webUrl: 'javascript:void(alert(origin))' })]);

    expect(publicMergeRequests[0].webUrl).toBe('');
    expect(collectStrings(publicMergeRequests)).not.toContain('javascript:void(alert(origin))');
  });

  it('leaves an ordinary webUrl untouched', async () => {
    const { publicMergeRequests } = await publish([aMergeRequest()]);

    expect(publicMergeRequests[0].webUrl).toBe('https://gitlab.example.com/open-group/open-project/-/merge_requests/1');
  });
});
