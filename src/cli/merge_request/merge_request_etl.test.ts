import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import type { GitLabTransport } from '../client';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import type { ETLProcessorOptions } from '../run/etl_processor';
import { errorChain } from '../run/logger';
import { ApiRequestError, requestFailure } from '../run/request_failure';
import { askedFor } from '../testing/asked_for';
import { collectStrings } from '../testing/collect_strings';
import { onePage, PAGE_SIZE, withinBound } from '../testing/connections';
import { permissiveDependencies } from '../testing/etl_harness';
import { failing } from '../testing/failing';
import { type DoubleOptions, gitlabDouble } from '../testing/gitlab_double';
import { clientErrorFrom } from '../testing/graphql_responses';
import { WORLD, type WorldMergeRequest } from '../testing/world';
import { MergeRequestETLProcessor, type mergeRequestsSchema, privateMergeRequestSchema } from './merge_request_etl';
import {
  type AdditionalMRInfo,
  additionalMRInfoQuery,
  MERGE_REQUEST_ACTIVITY,
  type MergeRequest,
  mergeRequestActivityQuery,
  mergeRequestsQuery,
} from './merge_request_fetch';
import { AUTHORED_MRS, MERGE_REQUEST_VARIANTS } from './merge_request_variants';

const A_PIPELINE = { duration: 60, status: 'SUCCESS', totalJobs: 3, failedJobsCount: 0 };

class TestableMergeRequestETLProcessor extends MergeRequestETLProcessor {
  constructor(options: ETLProcessorOptions) {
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

const publish = async (mergeRequests: MergeRequest[]): Promise<z.infer<typeof mergeRequestsSchema>> => {
  const processor = new TestableMergeRequestETLProcessor(permissiveDependencies());
  return processor.runValidate(await processor.runTransform({ mergeRequests, additionalInfo: new Map() }));
};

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

  // A redacted project answers the commits walk with `project: null`, so a count taken off it reads zero.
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

  it('publishes no commits for one the API gives no count for', async () => {
    const { publicMergeRequests } = await transform([aMergeRequest({ commitCount: null })]);

    expect(publicMergeRequests[0].commitCount).toBe(0);
  });

  it('itemises a published record\u2019s comments and commits by who made them', async () => {
    const busy = aMergeRequest({
      notes: {
        nodes: [
          { internal: false, author: { username: 'one' } },
          { internal: false, author: { username: 'one' } },
          { internal: false, author: { username: 'two' } },
          { internal: true, author: { username: 'a-member' } },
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

  // `satisfies` runs no excess-property check through a spread.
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
      notes: { nodes: [{ internal: false, author: { username: 'a-commenter' } }] },
      commits: { nodes: [{ author: { username: 'a-committer' } }] },
      pipelines: { nodes: [{ duration: 60, status: 'SUCCESS', totalJobs: 12, failedJobsCount: 0 }] },
    });
    const additionalInfo = new Map([
      [
        'open-group/open-project:1',
        { labels: withinBound([{ title: 'a-label' }]), milestone: { title: 'A milestone title' } },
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

const authored = (count: number, from: number, overrides: Partial<WorldMergeRequest> = {}): WorldMergeRequest[] =>
  Array.from({ length: count }, (_, at) => ({
    ...WORLD.openMergeRequest,
    gid: `gid://gitlab/MergeRequest/${from + at}`,
    iid: String(from + at),
    ...overrides,
  }));

const people = (count: number, named: string): string[] =>
  Array.from({ length: count }, (_, at) => `${named}-${at % 7}`);

interface Over {
  readonly options?: DoubleOptions;
  readonly through?: (transport: GitLabTransport) => GitLabTransport;
}

const over = (mergeRequests: readonly WorldMergeRequest[], { options = {}, through = (sent) => sent }: Over = {}) => {
  const requests = askedFor(through(gitlabDouble(options, { ...WORLD, mergeRequests })));
  const dependencies = permissiveDependencies({}, requests.transport);

  return { requests, dependencies, warnings: dependencies.logger.warnings };
};

const LIST_QUERY = mergeRequestsQuery(AUTHORED_MRS, EVERY_CAPABILITY);

const activityAsked = async (
  publishable: (projectPath: string) => boolean,
  mergeRequests: readonly WorldMergeRequest[] = [WORLD.openMergeRequest],
): Promise<{ query: string; variables: Record<string, unknown> }[]> => {
  const { requests, dependencies } = over(mergeRequests);
  vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockImplementation((input) => {
    const projectPublic = publishable(String(input));
    return Promise.resolve({ projectPublic, mrsPublic: projectPublic, issuesPublic: projectPublic });
  });

  await new TestableMergeRequestETLProcessor(dependencies).process();

  return requests.documents.flatMap((query, at) =>
    query === LIST_QUERY || query === additionalMRInfoQuery ? [] : [{ query, variables: requests.variables[at] }],
  );
};

describe('what a merge request is worth fetching', () => {
  it.each([
    ['takes the comments, the commits and the pipelines of one it will publish', true],
    ['leaves the comments and the commits of one the verdict has redacted off', false],
  ])('%s in one request', async (_, publishable) => {
    const [request, ...rest] = await activityAsked(() => publishable);

    expect(rest).toEqual([]);
    expect(request.query).toBe(mergeRequestActivityQuery);
    expect(request.variables).toMatchObject({ withNotes: publishable, withCommits: publishable });
  });

  it('asks separately for records of each disposition, as each verdict says', async () => {
    const closed = WORLD.closedProject.fullPath;
    const requests = await activityAsked(
      (projectPath) => projectPath !== closed,
      [WORLD.openMergeRequest, { ...WORLD.closedMergeRequest, variant: 'Authored' }],
    );

    expect(requests.map(({ variables }) => [variables.fullPath, variables.withNotes])).toEqual([
      [WORLD.openProject.fullPath, true],
      [closed, false],
    ]);
  });
});

describe('fetching merge requests', () => {
  it('collects every page, not just the first', async () => {
    const { dependencies } = over(authored(2 * PAGE_SIZE + 97, 9000));

    const { mergeRequests } = await new TestableMergeRequestETLProcessor(dependencies).runExtract();

    expect(new Set(mergeRequests.map((mr) => mr.id)).size).toBe(2 * PAGE_SIZE + 97);
  });
});

describe('the activity of a project\u2019s merge requests', () => {
  const gather = async (mergeRequests: WorldMergeRequest[]) => {
    const { requests, dependencies } = over(mergeRequests);

    const extracted = await new TestableMergeRequestETLProcessor(dependencies).runExtract();
    const sent = (document: string) => requests.documents.filter((candidate) => candidate === document).length;

    return {
      records: extracted.mergeRequests,
      batches: sent(mergeRequestActivityQuery),
      commentPages: sent(MERGE_REQUEST_ACTIVITY.notes.query),
    };
  };

  it('walks on for the merge request whose comments one page could not carry, and only for it', async () => {
    const { records, batches, commentPages } = await gather([
      ...authored(1, 9000, { noteAuthors: people(PAGE_SIZE + 20, 'commenter') }),
      ...authored(1, 9100, { noteAuthors: people(4, 'commenter') }),
    ]);

    expect(batches).toBe(1);
    expect(commentPages).toBe(1);
    expect(records.map((mr) => mr.notes?.nodes.length)).toEqual([PAGE_SIZE + 20, 4]);
  });

  it('walks each of the three connections on to its own end', async () => {
    const { records } = await gather(
      authored(1, 9000, {
        noteAuthors: people(PAGE_SIZE + 20, 'commenter'),
        commitAuthors: people(PAGE_SIZE + 5, 'committer'),
        pipelines: Array.from({ length: PAGE_SIZE + 7 }, () => A_PIPELINE),
      }),
    );

    expect(records.map((mr) => [mr.notes?.nodes.length, mr.commits?.nodes.length, mr.pipelines?.nodes.length])).toEqual(
      [[PAGE_SIZE + 20, PAGE_SIZE + 5, PAGE_SIZE + 7]],
    );
  });
});

describe('each merge request variant', () => {
  const mergeRequests = MERGE_REQUEST_VARIANTS.flatMap(({ mrType }, at) => authored(1, 9000 + at, { variant: mrType }));

  it.each(MERGE_REQUEST_VARIANTS)('gathers $file from $connection', async (variant) => {
    const { dependencies } = over(mergeRequests);

    await new MergeRequestETLProcessor({ ...dependencies, variant }).process();

    expect(dependencies.gathered.take(variant.file).publicMergeRequests).toHaveLength(1);
  });
});

/** A field that raised beside fields that resolved is a `200` carrying both `data` and `errors`. */
describe('when part of the merged query fails', () => {
  const partlyRaised = (part: 'notes' | 'commits' | 'pipelines') => {
    const resolved = { iid: '1', notes: onePage([]), commits: onePage([]), pipelines: onePage([]), [part]: null };
    const data = { project: { mergeRequests: withinBound([resolved]) } };
    const errors = [
      {
        message:
          "The resource that you are attempting to access does not exist or you don't have permission to perform this action",
        path: ['project', 'mergeRequests', 'nodes', 0, part],
      },
    ];

    return requestFailure({
      gql: clientErrorFrom({ status: 200, data, errors, body: JSON.stringify({ data, errors }) }),
    });
  };

  const failureFrom = (rejection: unknown): Promise<unknown> => {
    const { dependencies } = over([WORLD.openMergeRequest], {
      through: (transport) =>
        failing(transport, (operation) => (operation === 'GetMRActivity' ? rejection : undefined)),
    });

    return new TestableMergeRequestETLProcessor(dependencies).runExtract().then(
      () => null,
      (thrown: unknown) => thrown,
    );
  };

  it.each(['notes'] as const)('fails the run when the %s part raised and the other two resolved', async (part) => {
    const error = await failureFrom(await partlyRaised(part));

    expect(error).toBeInstanceOf(Error);
    expect(errorChain(error).join('\n')).toMatch(/does not exist or you don't have permission/);
  });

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

/** A project outside the token's reach answers `403` over REST and a clean `200`, `"project": null`, over GraphQL. */
describe('when a project answers with no project at all', () => {
  const processWithNullProject = () => {
    const { dependencies } = over(authored(1, 9000, { pipelines: [A_PIPELINE] }), {
      options: { unreachable: [WORLD.openProject] },
    });

    return new TestableMergeRequestETLProcessor(dependencies).process();
  };

  it('finishes the run and publishes the merge request the list did answer for', async () => {
    const published = await processWithNullProject();

    expect(published.publicMergeRequests).toHaveLength(1);
    expect(published.publicMergeRequests[0]).toMatchObject({
      commitCount: 0,
      pipelineCount: 0,
      pipelineDuration: 0,
    });
  });

  it('publishes no label or milestone from a lookup that did not answer', async () => {
    const published = await processWithNullProject();

    expect(published.publicMergeRequests[0].labels).toBeUndefined();
    expect(published.publicMergeRequests[0].milestone).toBeUndefined();
  });
});

describe('when a project answers without a merge request it was asked about', () => {
  const processWithRecordMissing = async () => {
    const [unread, read] = authored(2, 9000);
    const { dependencies, warnings } = over([unread, read], { options: { unreachable: [unread] } });

    const published = await new TestableMergeRequestETLProcessor(dependencies).process();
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
});

describe('privateMergeRequestSchema', () => {
  const aRedactedMergeRequest = () => ({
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
});
