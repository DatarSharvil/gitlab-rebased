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
import { askedFor } from '../testing/asked_for';
import { collectStrings } from '../testing/collect_strings';
import { onePage, PAGE_SIZE, pagesOf, withinBound } from '../testing/connections';
import { permissiveDependencies } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { clientErrorFrom } from '../testing/graphql_responses';
import { openProjects, WORLD, type World, type WorldMergeRequest, type WorldProject } from '../testing/world';
import {
  MergeRequestETLProcessor,
  type mergeRequestsSchema,
  privateMergeRequestSchema,
  publicMergeRequestSchema,
} from './merge_request_etl';
import {
  type AdditionalMRInfo,
  additionalMRInfoQuery,
  MERGE_REQUEST_ACTIVITY,
  MERGE_REQUEST_BATCH,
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
  pipelineDuration: 0,
  jobCount: 0,
  failedJobCount: 0,
  pipelineStatusCounts: [],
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
      pipelines: { nodes: [{ duration: 60, status: 'SUCCESS', totalJobs: 12, failedJobsCount: 0 }] },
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

/**
 * What the batch is cut to, which is a fact about the query rather than about the caller: a run
 * that asked for more merge requests than the connection answering holds would come back records
 * short, and the `pageInfo` beside it is what says so.
 */
describe('the activity query', () => {
  it('asks for as many merge requests as the batch the caller cuts to', () => {
    expect(mergeRequestActivityQuery).toContain(`first: ${MERGE_REQUEST_BATCH}`);
  });
});

const emptyConnection = onePage([]);

/**
 * What the batch answers with: one node per iid it was asked about, each carrying the first page of
 * every connection the request selected. Built off the variables rather than off a list, so a fake
 * cannot answer for a merge request the run did not ask about.
 */
const activityAnswer = (variables: Record<string, unknown>) => ({
  project: {
    mergeRequests: withinBound(
      ((variables.iids as string[] | undefined) ?? []).map((iid) => ({
        iid,
        notes: emptyConnection,
        commits: emptyConnection,
        pipelines: emptyConnection,
      })),
    ),
  },
});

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
    gql: <T>(query: string, variables: Record<string, unknown>): Promise<T> => {
      if (query === LIST_QUERY) {
        return Promise.resolve({ user: { authoredMergeRequests: pages[listRequests++] } } as T);
      }
      if (query === additionalMRInfoQuery) {
        return Promise.resolve({ project: { mergeRequests: { nodes: [] } } } as T);
      }
      if (activityFailure !== undefined && query === mergeRequestActivityQuery) {
        return Promise.reject(activityFailure);
      }
      return Promise.resolve(activityAnswer(variables) as T);
    },
    rest: () => Promise.reject(new Error('no REST call expected')),
  });

  return new TestableMergeRequestETLProcessor({ ...dependencies, client }).runExtract();
};

/**
 * Every request a run made over the merge requests its verdict decides about, apart from the two
 * it makes over the whole list. The document is reported beside the variables, so a run that
 * reached those connections some other way is one request off rather than one unexamined.
 */
const activityRequestsWhen = async (
  publishable: (projectPath: string) => boolean,
  records: MergeRequest[] = mergeRequestPages([1])[0].nodes,
): Promise<{ query: string; variables: Record<string, unknown> }[]> => {
  const dependencies = permissiveDependencies();
  vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockImplementation((input) => {
    const projectPublic = publishable(String(input));
    return Promise.resolve({ projectPublic, mrsPublic: projectPublic, issuesPublic: projectPublic });
  });

  const activity: { query: string; variables: Record<string, unknown> }[] = [];
  const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
    gql: <T>(query: string, variables: Record<string, unknown>): Promise<T> => {
      if (query === LIST_QUERY) {
        return Promise.resolve({ user: { authoredMergeRequests: onePage(records) } } as T);
      }
      if (query === additionalMRInfoQuery) {
        return Promise.resolve({ project: { mergeRequests: { nodes: [] } } } as T);
      }
      activity.push({ query, variables });
      return Promise.resolve(activityAnswer(variables) as T);
    },
    rest: () => Promise.reject(new Error('no REST call expected')),
  });

  await new TestableMergeRequestETLProcessor({ ...dependencies, client }).process(undefined);

  return activity;
};

/**
 * The verdict decides what a request selects rather than whether it is made, and so which batch a
 * record belongs to: a redacted merge request publishes its pipeline totals and nothing else these
 * connections fill, so a batch of them asks for the pipelines alone.
 */
describe('what a merge request is worth fetching', () => {
  it('takes the comments, the commits and the pipelines of one it will publish in one request', async () => {
    const [request, ...rest] = await activityRequestsWhen(() => true);

    expect(rest).toEqual([]);
    expect(request.query).toBe(mergeRequestActivityQuery);
    expect(request.variables).toMatchObject({ withNotes: true, withCommits: true, withPipelines: true });
  });

  it('leaves the comments and the commits of one the verdict has redacted off that same request', async () => {
    const [request, ...rest] = await activityRequestsWhen(() => false);

    expect(rest).toEqual([]);
    expect(request.query).toBe(mergeRequestActivityQuery);
    expect(request.variables).toMatchObject({ withNotes: false, withCommits: false, withPipelines: true });
  });

  it('asks the project it addresses for the merge requests it holds, by iid', async () => {
    const [request] = await activityRequestsWhen(() => true);

    expect(request.variables).toMatchObject({ fullPath: 'open-group/open-project', iids: ['2'] });
  });

  /**
   * Both dispositions in one run, which is what makes the disposition part of the grouping rather
   * than a flag read once: a record redacted after the batch it rode in was selected would be
   * published with the comments of one that was not.
   */
  it('asks separately for records of each disposition, as each verdict says', async () => {
    const closed = {
      name: 'Closed Project',
      visibility: 'public' as const,
      fullPath: 'closed-group/closed-project',
      id: 'gid://gitlab/Project/2',
    };
    const requests = await activityRequestsWhen(
      (projectPath) => projectPath !== closed.fullPath,
      [
        aMergeRequest({ id: 'gid://gitlab/MergeRequest/1', iid: '1' }),
        aMergeRequest({ id: 'gid://gitlab/MergeRequest/2', iid: '2', project: closed }),
      ],
    );

    expect(requests.map(({ variables }) => [variables.fullPath, variables.withNotes, variables.withPipelines])).toEqual(
      [
        ['open-group/open-project', true, true],
        [closed.fullPath, false, true],
      ],
    );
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
 * The saving itself, counted the way the graph's batched routes are: whole gathers against the
 * double, with every document written down. Each of the 186 merge requests of the reference run
 * cost a request of its own here until they were asked for a project at a time.
 */
describe('the activity of a project\u2019s merge requests', () => {
  /** The reader's own merge requests in one project, numbered from `from`, with `comments` each. */
  const authored = (project: WorldProject, count: number, from: number, comments = 0): WorldMergeRequest[] =>
    Array.from({ length: count }, (_, index) => ({
      ...WORLD.openMergeRequest,
      gid: `gid://gitlab/MergeRequest/${from + index}`,
      iid: String(from + index),
      variant: 'Authored' as const,
      project,
      noteAuthors: Array.from({ length: comments }, (_, at) => `commenter-${at % 7}`),
    }));

  const gather = async (mergeRequests: WorldMergeRequest[], projects: WorldProject[] = [...WORLD.projects]) => {
    const world: World = { ...WORLD, projects, mergeRequests };
    const { transport, documents } = askedFor(gitlabDouble({}, world));
    const dependencies = permissiveDependencies(
      { instanceUrl: world.instanceUrl, username: world.username, year: world.year },
      transport,
    );

    const extracted = await new TestableMergeRequestETLProcessor(dependencies).runExtract();
    const sent = (document: string) => documents.filter((candidate) => candidate === document).length;

    return {
      records: extracted.mergeRequests,
      batches: sent(mergeRequestActivityQuery),
      commentPages: sent(MERGE_REQUEST_ACTIVITY.notes.query),
    };
  };

  it('costs one request for the project, however many merge requests it holds', async () => {
    const { records, batches } = await gather(authored(WORLD.openProject, 12, 9000));

    expect(records).toHaveLength(12);
    expect(batches).toBe(1);
  });

  it('asks each project that holds any for its own', async () => {
    const [elsewhere] = openProjects(1, 'another-project');
    const { records, batches } = await gather(
      [...authored(WORLD.openProject, 3, 9000), ...authored(elsewhere, 3, 9100)],
      [...WORLD.projects, elsewhere],
    );

    expect(records).toHaveLength(6);
    expect(batches).toBe(2);
  });

  it('cuts a project holding more than one request can carry into batches of that size', async () => {
    const { records, batches } = await gather(authored(WORLD.openProject, MERGE_REQUEST_BATCH + 1, 9000));

    expect(records).toHaveLength(MERGE_REQUEST_BATCH + 1);
    expect(batches).toBe(2);
  });

  /**
   * The correctness the batch is bought at the price of: a page rides along on it for every record,
   * and a record that overflowed one has to be asked again on its own. The other record in the
   * batch pays nothing, which is the whole trade.
   */
  it('walks on for the merge request whose comments one page could not carry, and only for it', async () => {
    const { records, batches, commentPages } = await gather([
      ...authored(WORLD.openProject, 1, 9000, PAGE_SIZE + 20),
      ...authored(WORLD.openProject, 1, 9100, 4),
    ]);

    expect(batches).toBe(1);
    expect(commentPages).toBe(1);
    expect(records.map((mr) => mr.notes?.nodes.length)).toEqual([PAGE_SIZE + 20, 4]);
  });

  /**
   * Each connection has a continuation of its own, and a continuation paired with the wrong
   * selector reads back the page the caller already holds — which is a walk that never ends rather
   * than one that comes back short, so it is the three together that say the pairing is right.
   */
  it('walks each of the three connections on to its own end', async () => {
    const [one] = authored(WORLD.openProject, 1, 9000, PAGE_SIZE + 20);
    const { records } = await gather([
      {
        ...one,
        commitAuthors: Array.from({ length: PAGE_SIZE + 5 }, (_, at) => `committer-${at % 5}`),
        pipelines: Array.from({ length: PAGE_SIZE + 7 }, () => ({ duration: 60, status: 'SUCCESS', totalJobs: 3, failedJobsCount: 0 })), // prettier-ignore
      },
    ]);

    expect(records.map((mr) => [mr.notes?.nodes.length, mr.commits?.nodes.length, mr.pipelines?.nodes.length])).toEqual(
      [[PAGE_SIZE + 20, PAGE_SIZE + 5, PAGE_SIZE + 7]],
    );
  });

  // One answer, several records: the connections of each have to land on the record they belong to.
  it('gives each merge request in a batch the connections of that merge request', async () => {
    const [one, other] = authored(WORLD.openProject, 2, 9000);
    const { records } = await gather([
      { ...one, noteAuthors: ['a-commenter'], commitAuthors: ['a-committer', 'another-committer'], pipelines: [] },
      { ...other, noteAuthors: [], commitAuthors: [], pipelines: [{ duration: 60, status: 'SUCCESS', totalJobs: 3, failedJobsCount: 0 }] }, // prettier-ignore
    ]);

    expect(records.map((mr) => [mr.notes?.nodes.length, mr.commits?.nodes.length, mr.pipelines?.nodes.length])).toEqual(
      [
        [1, 2, 0],
        [0, 0, 1],
      ],
    );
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
      gql: <T>(query: string, variables: Record<string, unknown>): Promise<T> => {
        if (query === listQuery) {
          return Promise.resolve({ user: { [variant.connection]: mergeRequestPages([1])[0] } } as T);
        }
        if (query === additionalMRInfoQuery) {
          return Promise.resolve({ project: { mergeRequests: { nodes: [] } } } as T);
        }
        return Promise.resolve(activityAnswer(variables) as T);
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

/**
 * Three queries could fail one at a time; one query fails whole, and now for a batch of records
 * rather than for one. The shape that decides what that means is GitLab's answer to a field that
 * raised beside fields that resolved — HTTP 200 carrying `data` for the parts that answered and
 * `errors` for the part that did not — because that is the only way a merged query can
 * half-succeed, and the two halves arrive together.
 *
 * `graphql-request` refuses such a response outright, and this is where the project agrees with it:
 * the run fails. Reading the `data` beside the `errors` would publish a merge request counted from
 * the connections that answered, with the one that raised silently at zero, and no run that
 * followed would be able to tell that from a merge request with nothing to count.
 */
describe('when part of the merged query fails', () => {
  const partlyRaised = (part: 'notes' | 'commits' | 'pipelines') => {
    const resolved = { iid: '2', notes: emptyConnection, commits: emptyConnection, pipelines: emptyConnection, [part]: null }; // prettier-ignore
    const data = { project: { mergeRequests: withinBound([resolved]) } };
    const errors = [
      {
        message:
          "The resource that you are attempting to access does not exist or you don't have permission to perform this action",
        path: ['project', 'mergeRequests', 'nodes', 0, part],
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
  const processWithNullProject = async (records = 1) => {
    const dependencies = permissiveDependencies();
    const warnings: string[] = [];
    vi.spyOn(dependencies.logger, 'warning').mockImplementation((message: string) => {
      warnings.push(message);
    });

    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
      gql: <T>(query: string): Promise<T> => {
        if (query === LIST_QUERY) {
          return Promise.resolve({ user: { authoredMergeRequests: mergeRequestPages([records])[0] } } as T);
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
      pipelineDuration: 0,
    });
  });

  it('publishes no label or milestone from a lookup that did not answer', async () => {
    const { published } = await processWithNullProject();

    expect(published.publicMergeRequests[0].labels).toBeUndefined();
    expect(published.publicMergeRequests[0].milestone).toBeUndefined();
  });

  // Two lookups go through a nullable project root — the activity batch and the label batch — and
  // a count is the one thing the per-request log lines cannot give.
  it('says in the log how many lookups answered with nothing', async () => {
    const { warnings } = await processWithNullProject();

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('Could not read 2');
    expect(warnings[0]).toContain('2 answered with no project or group');
  });

  /**
   * And stays a count of the lookups, which is what the sentence it appears in says it is: the
   * batch asks about a project's merge requests at once, so an unreadable project is one refusal
   * however many records rode on the request. Every one of them is still redacted.
   */
  it('counts the lookup rather than the records that rode on it', async () => {
    const { published, warnings } = await processWithNullProject(4);

    expect(published.publicMergeRequests).toHaveLength(4);
    expect(warnings[0]).toContain('Could not read 2');
  });
});

/**
 * The other half of that, and the half only a batch has: the project answers, and a record the
 * request named is not among the nodes — a merge request deleted between the list walk and this
 * request. Nothing throws and no root is null, so the record would otherwise be published with
 * zero pipelines and read exactly like one that ran none.
 */
describe('when a project answers without a merge request it was asked about', () => {
  const processWithRecordMissing = async () => {
    const dependencies = permissiveDependencies();
    const warnings: string[] = [];
    vi.spyOn(dependencies.logger, 'warning').mockImplementation((message: string) => {
      warnings.push(message);
    });

    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
      gql: <T>(query: string): Promise<T> => {
        if (query === LIST_QUERY) {
          return Promise.resolve({ user: { authoredMergeRequests: mergeRequestPages([2])[0] } } as T);
        }
        if (query === additionalMRInfoQuery) {
          return Promise.resolve({ project: { mergeRequests: { nodes: [] } } } as T);
        }
        // The project, answering for the second of the two records and not for the first.
        return Promise.resolve(activityAnswer({ iids: ['3'] }) as T);
      },
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    const published = await new TestableMergeRequestETLProcessor({ ...dependencies, client }).process(undefined);
    return { published, warnings };
  };

  it('publishes both records, the one it could read and the one it could not', async () => {
    const { published } = await processWithRecordMissing();

    expect(published.publicMergeRequests).toHaveLength(2);
    expect(published.publicMergeRequests[0]).toMatchObject({ pipelineCount: 0 });
  });

  it('counts the record the answer had nothing for, rather than letting it read as empty', async () => {
    const { warnings } = await processWithRecordMissing();

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('Could not read 1');
    expect(warnings[0]).toContain('1 answered with no project or group');
  });

  it('says nothing when every project answered', async () => {
    const dependencies = permissiveDependencies();
    const warnings: string[] = [];
    vi.spyOn(dependencies.logger, 'warning').mockImplementation((message: string) => {
      warnings.push(message);
    });

    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
      gql: <T>(query: string, variables: Record<string, unknown>): Promise<T> => {
        if (query === LIST_QUERY) {
          return Promise.resolve({ user: { authoredMergeRequests: mergeRequestPages([1])[0] } } as T);
        }
        if (query === additionalMRInfoQuery) {
          return Promise.resolve({ project: { mergeRequests: { nodes: [] } } } as T);
        }
        return Promise.resolve(activityAnswer(variables) as T);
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
    pipelineDuration: 0,
    jobCount: 0,
    failedJobCount: 0,
    pipelineStatusCounts: [],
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
