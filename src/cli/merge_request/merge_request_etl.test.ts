import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import type { GitLabTransport } from '../client';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import type { ETLProcessorOptions } from '../run/etl_processor';
import { errorChain } from '../run/logger';
import { ApiRequestError, operationFailure, requestFailure } from '../run/request_failure';
import { askedFor } from '../testing/asked_for';
import { classifying } from '../testing/classifier';
import { onePage, PAGE_SIZE, withinBound } from '../testing/connections';
import { permissiveDependencies, withoutRetryBackoff } from '../testing/etl_harness';
import { failing } from '../testing/failing';
import { type DoubleOptions, gitlabDouble } from '../testing/gitlab_double';
import { clientErrorFrom, requestTimedOutResponse } from '../testing/graphql_responses';
import { WORLD, type WorldMergeRequest } from '../testing/world';
import { type Enriched, MergeRequestETLProcessor } from './merge_request_etl';
import { MERGE_REQUEST_ACTIVITY, mergeRequestActivityQuery, mergeRequestsQuery } from './merge_request_fetch';
import { ASSIGNED_MRS, AUTHORED_MRS, MERGE_REQUEST_VARIANTS } from './merge_request_variants';

const A_PIPELINE = { duration: 60, status: 'SUCCESS', totalJobs: 3, failedJobsCount: 0 };

class TestableMergeRequestETLProcessor extends MergeRequestETLProcessor {
  constructor(options: ETLProcessorOptions & { enriched: Enriched }) {
    super({ ...options, variant: AUTHORED_MRS });
  }

  runExtract() {
    return this.extract();
  }
}

describe('the activity a run asks for', () => {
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
  mergeRequests: readonly WorldMergeRequest[],
) => {
  const { requests, dependencies } = over(mergeRequests);
  const classifier = classifying((_kind, { projectPath }) => ({
    isPrivate: !publishable(projectPath ?? ''),
    reason: 'decided in this test',
  }));

  const published = await new TestableMergeRequestETLProcessor({ ...dependencies, classifier }).process();
  const asked = requests.documents.flatMap((query, at) =>
    query === LIST_QUERY ? [] : [{ query, variables: requests.variables[at] }],
  );

  return { asked, published: [...published.publicMergeRequests, ...published.privateMergeRequests] };
};

describe('what a merge request is worth fetching', () => {
  it.each([
    ['takes the milestone, labels, comments, commits and pipelines of one it will publish', true, '17.0'],
    ['takes only the milestone and the pipelines of one the verdict has redacted', false, PRIVATE_MILESTONE],
  ])('%s, in one request', async (_, publishable, milestone) => {
    const {
      asked: [request, ...rest],
      published,
    } = await activityAsked(() => publishable, authored(1, 9000, { milestone: '17.0' }));

    expect(rest).toEqual([]);
    expect(request.query).toBe(mergeRequestActivityQuery);
    expect(request.variables).toMatchObject({ published: publishable });
    expect(published[0].milestone).toBe(milestone);
  });

  it('asks separately for records of each disposition, as each verdict says', async () => {
    const closed = WORLD.closedProject.fullPath;
    const { asked } = await activityAsked(
      (projectPath) => projectPath !== closed,
      [WORLD.openMergeRequest, { ...WORLD.closedMergeRequest, variant: 'Authored' }],
    );

    expect(asked.map(({ variables }) => [variables.fullPath, variables.published])).toEqual([
      [WORLD.openProject.fullPath, true],
      [closed, false],
    ]);
  });
});

describe('fetching merge requests', () => {
  it('collects every page, not just the first', async () => {
    const { dependencies } = over(authored(2 * PAGE_SIZE + 97, 9000));

    const mergeRequests = await new TestableMergeRequestETLProcessor(dependencies).runExtract();

    expect(new Set(mergeRequests.map((mr) => mr.id)).size).toBe(2 * PAGE_SIZE + 97);
  });

  it('publishes once a merge request merged on the stroke of a month, which both months answer with', async () => {
    const { dependencies } = over(authored(1, 9000, { mergedAt: `${WORLD.year}-04-01T00:00:00Z` }));

    expect((await new TestableMergeRequestETLProcessor(dependencies).process()).publicMergeRequests).toHaveLength(1);
  });

  it('asks a page GitLab answers Request timed out once more, then for half, and stops at one naming the query', async () => {
    const inMarch = ({ startDate }: Record<string, unknown>) => String(startDate).startsWith(`${WORLD.year}-03-01`);
    const { requests, dependencies } = over([], {
      through: (transport) =>
        failing(transport, (operation, variables) =>
          operation === 'AuthoredMergeRequests' && inMarch(variables)
            ? operationFailure(requestTimedOutResponse)
            : undefined,
        ),
    });

    const thrown = await withoutRetryBackoff(() =>
      new TestableMergeRequestETLProcessor(dependencies).runExtract().catch((error: unknown) => error),
    );

    const pages = requests.variables.filter(inMarch).map(({ first }) => first);
    expect(pages).toEqual([100, 100, 50, 50, 25, 25, 12, 12, 6, 6, 3, 3, 1, 1]);
    expect(errorChain(thrown)[0]).toBe('GitLab timed out answering GQL (AuthoredMergeRequests)');
  });
});

describe('the activity of a project\u2019s merge requests', () => {
  const gather = async (mergeRequests: WorldMergeRequest[]) => {
    const { requests, dependencies } = over(mergeRequests);

    const extracted = await new TestableMergeRequestETLProcessor(dependencies).runExtract();
    const sent = (document: string) => requests.documents.filter((candidate) => candidate === document).length;

    return {
      records: extracted,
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

describe('a merge request in two roles', () => {
  it('is enriched once, and published with its activity in both', async () => {
    const [mergeRequest] = authored(1, 9000, { pipelines: [A_PIPELINE] });
    const { requests, dependencies } = over([mergeRequest, { ...mergeRequest, variant: 'Assigned' }]);

    for (const variant of [ASSIGNED_MRS, AUTHORED_MRS]) {
      await new MergeRequestETLProcessor({ ...dependencies, variant }).process();
    }

    expect(requests.documents.filter((query) => query === mergeRequestActivityQuery)).toHaveLength(1);
    expect(dependencies.gathered.take('authored_merge_requests').publicMergeRequests[0].pipelineCount).toBe(1);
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
      pipelineCount: null,
      pipelineDuration: null,
    });
  });

  it('publishes no label or milestone from a lookup that did not answer', async () => {
    const published = await processWithNullProject();

    expect(published.publicMergeRequests[0].labels).toBeUndefined();
    expect(published.publicMergeRequests[0].milestone).toBeUndefined();
  });
});

describe('a merge request from a fork deleted since it merged', () => {
  it('is published with no pipelines', async () => {
    const { dependencies } = over(authored(1, 9000, { pipelines: [A_PIPELINE], sourceProjectDeleted: true }));

    const published = await new TestableMergeRequestETLProcessor(dependencies).process();

    expect(published.publicMergeRequests[0]).toMatchObject({ pipelineCount: 0 });
  });
});

describe('a merge request in a project whose CI the token cannot read', () => {
  const timingOut = (transport: GitLabTransport) =>
    failing(transport, (operation) =>
      operation === 'GetMRActivity' ? operationFailure(requestTimedOutResponse) : undefined,
    );

  it.each([
    ['asked in a batch', undefined],
    ['paged after the batch timed out', timingOut],
  ])('is published with its pipeline figures withheld, not counted to zero, %s', async (_, through) => {
    const { dependencies } = over(authored(1, 9000, { pipelines: [A_PIPELINE] }), {
      options: { ciUnreadable: [WORLD.openProject] },
      through,
    });

    const published = await withoutRetryBackoff(() => new TestableMergeRequestETLProcessor(dependencies).process());

    expect(published.publicMergeRequests[0]).toMatchObject({
      pipelineCount: null,
      pipelineDuration: null,
      jobCount: null,
      failedJobCount: null,
      pipelineStatusCounts: null,
    });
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
    expect(published.publicMergeRequests[0]).toMatchObject({ pipelineCount: null });
  });

  it('counts the record the answer had nothing for, rather than letting it read as empty', async () => {
    const { warnings } = await processWithRecordMissing();

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('Could not read 1');
    expect(warnings[0]).toContain('1 answered with no project or group');
  });
});
