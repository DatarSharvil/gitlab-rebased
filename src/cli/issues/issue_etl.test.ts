import { describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import type { GitLabTransport } from '../client';
import { projectDetailsGidQuery } from '../projects/project_info_fetch';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import { ApiRequestError, requestLabel } from '../request_failure';
import { askedFor } from '../testing/asked_for';
import { collectStrings } from '../testing/collect_strings';
import { onePage, PAGE_SIZE, withinBound } from '../testing/connections';
import { liveDependencies, permissiveDependencies } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type World } from '../testing/world';
import {
  IssueETLProcessor,
  type IssueWithType,
  type issuesSchema,
  privateIssueSchema,
  publicIssueSchema,
} from './issue_etl';
import {
  type Issue,
  type IssueNotesResponse,
  issueAuthoredQuery,
  issueCommentsQuery,
  issueNotesQuery,
  type Project,
} from './issue_fetch';

class TestableIssueETLProcessor extends IssueETLProcessor {
  runTransform(issues: IssueWithType[]) {
    return this.transform(issues);
  }

  runValidate(data: z.infer<typeof issuesSchema>) {
    return this.validate(data);
  }
}

const publicProject: Project = {
  id: 'gid://gitlab/Project/1',
  name: 'Open Project',
  fullPath: 'open-group/open-project',
  visibility: 'public',
};

const anIssue = (overrides: Partial<Issue> = {}): Issue => ({
  id: 'gid://gitlab/Issue/100',
  iid: '1',
  title: 'An ordinary issue title',
  webUrl: 'https://gitlab.example.com/open-group/open-project/-/issues/1',
  createdAt: '2026-03-01T00:00:00Z',
  closedAt: null,
  state: 'opened',
  confidential: false,
  weight: null,
  // The API returns a bare database id here, which is why #fetchProject builds the GID from it.
  projectId: '1',
  blockedByIssues: { nodes: [] },
  labels: withinBound([]),
  notes: { nodes: [] },
  project: publicProject,
  author: { username: 'author' },
  assignees: withinBound([]),
  ...overrides,
});

const aPublishedPublicIssue = (): z.infer<typeof publicIssueSchema> => ({
  issueTypes: ['Authored'],
  projectId: 'gid://gitlab/Project/1',
  private: false,
  createdAt: '2026-03-01T00:00:00Z',
  closedAt: null,
  confidential: false,
  weight: null,
  state: 'opened',
  hasBlockingIssues: false,
  hasEpic: false,
  commentCount: 0,
  milestone: null,
  commentCounts: [],
  iid: '1',
  projectGroupFullPath: null,
  assigneeUsernames: [],
  id: 'gid://gitlab/Issue/100',
  title: 'An ordinary issue title',
  webUrl: 'https://gitlab.example.com/open-group/open-project/-/issues/1',
  projectName: 'Open Project',
  projectFullPath: 'open-group/open-project',
  authorUsername: 'author',
  labels: [],
  epicId: null,
});

const transform = (issues: Issue[]): Promise<z.infer<typeof issuesSchema>> => {
  const processor = new TestableIssueETLProcessor(permissiveDependencies());
  return processor.runTransform(issues.map((issue) => ({ ...issue, issueType: 'Authored' as const })));
};

// What `process()` runs: transform, then validate. A schema guard is only worth what the caller
// that reaches it is worth.
const publish = async (issues: Issue[]): Promise<z.infer<typeof issuesSchema>> => {
  const processor = new TestableIssueETLProcessor(permissiveDependencies());
  return processor.runValidate(
    await processor.runTransform(issues.map((issue) => ({ ...issue, issueType: 'Authored' as const }))),
  );
};

describe('publicIssueSchema', () => {
  it('accepts a record whose raw facts are all public', () => {
    expect(publicIssueSchema.safeParse(aPublishedPublicIssue()).success).toBe(true);
  });

  it('rejects a record whose confidential flag is set', () => {
    const result = publicIssueSchema.safeParse({ ...aPublishedPublicIssue(), confidential: true });
    expect(result.success).toBe(false);
  });

  it('rejects a record the classifier marked private', () => {
    const result = publicIssueSchema.safeParse({ ...aPublishedPublicIssue(), private: true });
    expect(result.success).toBe(false);
  });

  // An epic's title and confidentiality reach this record through an object the issue's own
  // verdict never looked at.
  it('carries the epic as a flag and an id, never as anything the epic itself said', () => {
    const shape = Object.keys(publicIssueSchema.shape);

    expect(shape).toContain('hasEpic');
    expect(shape).toContain('epicId');
    expect(shape.filter((key) => /^epic(?!Id$)/.test(key) || key === 'blockedByIssues')).toEqual([]);
  });
});

describe('IssueETLProcessor.transform', () => {
  it('publishes an ordinary issue from a public project', async () => {
    const { publicIssues, privateIssues } = await transform([anIssue()]);

    expect(privateIssues).toHaveLength(0);
    expect(publicIssues).toHaveLength(1);
    expect(publicIssues[0].title).toBe('An ordinary issue title');
  });

  it('redacts a confidential issue even when its project is public', async () => {
    const confidential = anIssue({
      id: 'gid://gitlab/Issue/200',
      title: 'A confidential issue title',
      confidential: true,
    });

    const { publicIssues, privateIssues } = await transform([confidential]);

    expect(publicIssues).toHaveLength(0);
    expect(privateIssues).toHaveLength(1);
    expect(privateIssues[0].issueId).toBe('gid://gitlab/Issue/200');
  });

  it('redacts an issue whose project is not public, even when the classifier says it is', async () => {
    // The stubbed classifier answers public for everything, so the raw-facts branch of `transform`
    // is the only thing that can redact here.
    const closedProject = anIssue({
      id: 'gid://gitlab/Issue/300',
      title: 'An issue in a closed project',
      project: { ...publicProject, fullPath: 'closed-group/closed-project', visibility: 'private' },
    });

    const { publicIssues, privateIssues } = await transform([closedProject]);

    expect(publicIssues).toHaveLength(0);
    expect(privateIssues).toHaveLength(1);

    const published = collectStrings(publicIssues);
    expect(published).not.toContain('An issue in a closed project');
    expect(published).not.toContain('closed-group/closed-project');
  });

  it('redacts an issue whose project group is not public, even when the classifier says it is', async () => {
    const closedGroup = anIssue({
      id: 'gid://gitlab/Issue/301',
      title: 'An issue in a closed group',
      project: {
        ...publicProject,
        group: { id: 'gid://gitlab/Group/2', fullPath: 'closed-group', visibility: 'private' },
      },
    });

    const { publicIssues, privateIssues } = await transform([closedGroup]);

    expect(publicIssues).toHaveLength(0);
    expect(privateIssues).toHaveLength(1);

    const published = collectStrings(publicIssues);
    expect(published).not.toContain('An issue in a closed group');
    expect(published).not.toContain('closed-group');
  });

  it('leaks no confidential content into the public bucket', async () => {
    const confidential = anIssue({
      id: 'gid://gitlab/Issue/200',
      title: 'A confidential issue title',
      webUrl: 'https://gitlab.example.com/open-group/open-project/-/issues/2',
      confidential: true,
    });

    const { publicIssues } = await transform([anIssue(), confidential]);

    const published = collectStrings(publicIssues);
    expect(published).not.toContain('A confidential issue title');
    expect(published).not.toContain('https://gitlab.example.com/open-group/open-project/-/issues/2');
  });

  it("keeps the linked epic's title out of published output", async () => {
    const withEpic = anIssue({
      epic: {
        id: 'gid://gitlab/Epic/9',
        title: 'A parent epic title',
        confidential: true,
      },
    });

    const { publicIssues } = await transform([withEpic]);

    expect(publicIssues).toHaveLength(1);
    expect(publicIssues[0].hasEpic).toBe(true);
    expect(collectStrings(publicIssues)).not.toContain('A parent epic title');
  });

  // The query asks for one blocking issue and its id, because whether the issue is blocked is the
  // whole of what gets published. Nothing that identifies the blocker is fetched, so nothing that
  // identifies it can leak.
  it('reports an issue as blocked without publishing anything about what blocks it', async () => {
    const blocked = anIssue({
      blockedByIssues: { nodes: [{ id: 'gid://gitlab/Issue/300' }] },
    });

    const { publicIssues } = await transform([blocked]);

    expect(publicIssues).toHaveLength(1);
    expect(publicIssues[0].hasBlockingIssues).toBe(true);
    expect(collectStrings(publicIssues)).not.toContain('gid://gitlab/Issue/300');
  });

  // An instance without the enterprise fields sends none of them back. Before the capability
  // probe the run died here, on `blockedByIssues.nodes` of undefined, four processors in.
  it('publishes an issue from an instance that answers for none of the enterprise fields', async () => {
    const fromCommunityEdition = anIssue({ weight: undefined, blockedByIssues: undefined, epic: undefined });

    const { publicIssues } = await transform([fromCommunityEdition]);

    expect(publicIssues).toHaveLength(1);
    expect(publicIssues[0].weight).toBeNull();
    expect(publicIssues[0].hasBlockingIssues).toBe(false);
    expect(publicIssues[0].hasEpic).toBe(false);
    expect(publicIssueSchema.safeParse(publicIssues[0]).success).toBe(true);
  });

  it('names an absent author rather than publishing nothing for it', async () => {
    const { publicIssues } = await transform([anIssue({ author: undefined })]);

    expect(publicIssues).toHaveLength(1);
    expect(publicIssues[0].authorUsername).toBe('unknown');
    expect(publicIssueSchema.safeParse(publicIssues[0]).success).toBe(true);
  });

  it('produces output the public schema accepts', async () => {
    const { publicIssues } = await transform([anIssue()]);

    for (const issue of publicIssues) {
      expect(publicIssueSchema.safeParse(issue).success).toBe(true);
    }
  });

  // The redacted branch is built by spreading a shared object, and TypeScript runs no
  // excess-property check through a spread. A key the redacted schema does not declare
  // reaches this record with `compile:cli` green, and its `satisfies` cannot see it. So the
  // fixture fills every field the builder leaves empty: a key written only where one of them
  // is populated is invisible here otherwise.
  it('produces redacted output the redacted schema accepts', async () => {
    const { privateIssues } = await transform([
      anIssue({
        confidential: true,
        closedAt: '2026-03-03T00:00:00Z',
        weight: 3,
        milestone: { title: 'A confidential milestone title' },
        epic: { id: 'gid://gitlab/Epic/9', title: 'A parent epic title', confidential: true },
        blockedByIssues: { nodes: [{ id: 'gid://gitlab/Issue/300' }] },
        labels: withinBound([{ title: 'a-label' }]),
        notes: { nodes: [{ internal: false, author: { username: 'a-commenter' } }] },
        assignees: withinBound([{ username: 'an-assignee' }]),
      }),
    ]);

    expect(privateIssues).toHaveLength(1);
    for (const issue of privateIssues) {
      expect(privateIssueSchema.safeParse(issue).error?.issues ?? []).toEqual([]);
    }
  });

  it('buckets a redacted milestone rather than publishing its title', async () => {
    const confidential = anIssue({
      confidential: true,
      milestone: { title: 'A confidential milestone title' },
    });

    const { privateIssues } = await transform([confidential]);

    expect(privateIssues).toHaveLength(1);
    expect(privateIssues[0].milestone).toBe(PRIVATE_MILESTONE);
    expect(collectStrings(privateIssues)).not.toContain('A confidential milestone title');
  });

  it('leaves a redacted issue with no milestone at null rather than inventing a bucket', async () => {
    const { privateIssues } = await transform([anIssue({ confidential: true, milestone: null })]);

    expect(privateIssues[0].milestone).toBeNull();
  });

  it('counts a redacted issue\u2019s comments without naming who wrote them', async () => {
    const confidential = anIssue({
      confidential: true,
      notes: {
        nodes: [
          { internal: false, author: { username: 'a-colleague' } },
          { internal: false, author: { username: 'another-colleague' } },
        ],
      },
    });

    const { privateIssues } = await transform([confidential]);

    expect(privateIssues[0].commentCount).toBe(2);
    expect(collectStrings(privateIssues)).not.toContain('a-colleague');
    expect(collectStrings(privateIssues)).not.toContain('another-colleague');
  });

  it('leaves a member-only note out of a published record entirely', async () => {
    const discussed = anIssue({
      notes: {
        nodes: [
          { internal: false, author: { username: 'a-public-commenter' } },
          { internal: true, author: { username: 'a-member' } },
        ],
      },
    });

    const { publicIssues } = await transform([discussed]);
    const [issue] = publicIssues;

    expect(issue.commentCount).toBe(1);
    expect(issue.commentCounts).toEqual([{ author: 'a-public-commenter', numberOfComments: 1 }]);
    expect(collectStrings(publicIssues)).not.toContain('a-member');
  });

  it('asks the API which notes are internal', () => {
    expect(issueNotesQuery).toMatch(/\binternal\b/);
  });

  // A field the document selects but no interface declares is unreadable, so nothing else in the
  // build can notice it. Both documents, off the one fragment: a field added to the batch and not
  // to the continuation is a walk whose later pages come back short.
  it.each([
    ['the batch', issueNotesQuery],
    ['the continuation that walks one issue\u2019s comments on', issueCommentsQuery],
  ])('asks for nothing else about a note, on %s', (_document, query) => {
    const document = query.replace(/\s+/g, ' ');

    expect(document).toContain('fragment CommentedBy on Note { internal author { username } }');
    // And that the fragment is the whole of the selection, so a field added beside it is caught too.
    expect(document).toContain('nodes { ...CommentedBy }');
  });

  it('redacts an issue whose project cannot be resolved instead of dropping it', async () => {
    const { publicIssues, privateIssues } = await transform([anIssue({ project: undefined })]);

    expect(publicIssues).toHaveLength(0);
    expect(privateIssues).toHaveLength(1);
    expect(privateIssues[0].projectId).toBe('gid://gitlab/Project/1');
    expect(collectStrings(privateIssues)).not.toContain('An ordinary issue title');
  });
});

describe('privateIssueSchema', () => {
  const aRedactedIssue = () => ({
    issueTypes: ['Authored' as const],
    issueId: 'gid://gitlab/Issue/100',
    projectId: 'gid://gitlab/Project/1',
    private: true as const,
    createdAt: '2026-03-01T00:00:00Z',
    closedAt: null,
    weight: null,
    state: 'opened',
    hasBlockingIssues: false,
    hasEpic: false,
    commentCount: 0,
    milestone: null,
  });

  it('accepts the shape the processor builds', () => {
    expect(privateIssueSchema.safeParse(aRedactedIssue()).success).toBe(true);
    expect(privateIssueSchema.safeParse({ ...aRedactedIssue(), milestone: PRIVATE_MILESTONE }).success).toBe(true);
  });

  // The field is declared on both schemas, so the pair's own difference says nothing about it and
  // `published_data.test.ts` does not reach it. What is narrowed here is the value, not the key.
  it('rejects a milestone that is not the bucket', () => {
    const result = privateIssueSchema.safeParse({ ...aRedactedIssue(), milestone: '17.6' });
    expect(result.success).toBe(false);
  });
});

describe('IssueETLProcessor.validate', () => {
  it('coerces a webUrl that is not an http(s) URL to an empty string', async () => {
    const { publicIssues } = await publish([anIssue({ webUrl: 'javascript:void(alert(origin))' })]);

    expect(publicIssues[0].webUrl).toBe('');
    expect(collectStrings(publicIssues)).not.toContain('javascript:void(alert(origin))');
  });

  it('leaves an ordinary webUrl untouched', async () => {
    const { publicIssues } = await publish([anIssue()]);

    expect(publicIssues[0].webUrl).toBe('https://gitlab.example.com/open-group/open-project/-/issues/1');
  });
});

/**
 * The issue list is user-scoped, so it answers for issues in projects the token cannot then read
 * — 652 issues across 19 projects, on one measured account. The project batch that decides
 * publishability is the root that answers with nothing on that path.
 */
describe('when an issue is in a project the token cannot read', () => {
  const anIssueNode = () => ({
    id: 'gid://gitlab/Issue/100',
    iid: '1',
    title: 'An ordinary issue title',
    webUrl: 'https://gitlab.example.com/closed-group/internal-project/-/issues/1',
    createdAt: '2026-03-01T00:00:00Z',
    closedAt: null,
    state: 'opened',
    confidential: false,
    projectId: '1',
    labels: { nodes: [] },
  });

  /** A project private to this token, answered the way GitLab answers for one over each protocol. */
  const refusing: GitLabTransport['gql'] = <T>(query: string): Promise<T> => {
    if (query === projectDetailsGidQuery) {
      return Promise.resolve({ projects: { nodes: [] } } as T);
    }
    return Promise.resolve({ issues: onePage([anIssueNode()]) } as T);
  };

  const processAgainst = async (gql: GitLabTransport['gql']) => {
    const { transport, documents } = askedFor({
      gql,
      rest: () => Promise.reject(new ApiRequestError('404 Not Found', { status: 404 })),
    });
    const dependencies = permissiveDependencies({}, transport);
    const warnings: string[] = [];
    vi.spyOn(dependencies.logger, 'warning').mockImplementation((message: string) => {
      warnings.push(message);
    });

    const published = await new IssueETLProcessor(dependencies).process(undefined);
    return { published, warnings, documents };
  };

  /**
   * The direction that matters: an issue whose project could not be read is published redacted,
   * never on the strength of the lookup that did not happen. `projects(ids:)` filters an
   * unreadable project out of the connection rather than nulling it, so this arrives as an empty
   * list — the shape the code has treated as no-data since before this ticket.
   */
  it('redacts the issue rather than publishing it', async () => {
    const { published } = await processAgainst(refusing);

    expect(published.publicIssues).toEqual([]);
    expect(published.privateIssues).toHaveLength(1);
    expect(collectStrings(published.privateIssues)).not.toContain('closed-group/internal-project');
  });

  /**
   * Not asked for and refused, but never asked for at all: the comments query is rooted at the
   * project the lookup could not read, so there is no path to ask down — and nothing readable at
   * the end of one, because a project a token cannot read holds no comments it can read either.
   */
  it('asks nothing about its comments, and finishes the run', async () => {
    const { published, documents, warnings } = await processAgainst(refusing);

    expect(documents.filter((document) => document === issueNotesQuery)).toEqual([]);
    expect(published.privateIssues[0].commentCount).toBe(0);
    // One issue, reached as both authored and assigned, and looked up once for each of that.
    // Filtered rather than counted: the redaction of each issue warns on its own account.
    const report = warnings.filter((warning) => warning.startsWith('Could not read'));
    expect(report).toHaveLength(1);
    expect(report[0]).toContain('1 not found');
  });
});

/**
 * 47 issues over 20 projects, on the reference run. The query is rooted at a project and takes a
 * list of iids, so the run asks 20 times rather than 47 — and only an issue whose comments
 * overflowed the page riding on that answer is asked again on its own.
 */
describe('the comments of the issues a run reached', () => {
  /** Both of the world's landmark issues in the one project, so a batch has two to carry. */
  const inOneProject = (commentersByIid: Record<string, string[]> = {}): World => ({
    ...WORLD,
    issues: WORLD.issues.map((issue) => ({
      ...issue,
      project: WORLD.openProject,
      noteAuthors: commentersByIid[issue.iid] ?? [],
    })),
  });

  const manyCommenters = (count: number): string[] => Array.from({ length: count }, (_, index) => `commenter-${index}`);

  const gather = async (world: World, over: (double: GitLabTransport) => GitLabTransport = (double) => double) => {
    const { transport, documents } = askedFor(over(gitlabDouble({}, world)));
    const asked: Record<string, unknown>[] = [];

    const published = await new IssueETLProcessor(
      permissiveDependencies(
        { instanceUrl: world.instanceUrl, username: world.username, year: world.year },
        {
          gql: <T>(document: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> => {
            if (document === issueNotesQuery) {
              asked.push(variables);
            }
            return transport.gql<T>(document, variables, signal);
          },
          rest: transport.rest,
        },
      ),
    ).process(undefined);

    return {
      asked,
      documents,
      commentCounts: Object.fromEntries(published.publicIssues.map((issue) => [issue.iid, issue.commentCount])),
    };
  };

  it('asks one project about both of its issues by iid, rather than the API about each by id', async () => {
    const { asked } = await gather(inOneProject());

    expect(asked).toEqual([{ fullPath: 'open-group/open-project', iids: ['5', '6'] }]);
  });

  it('counts the comments each of them carries', async () => {
    const { commentCounts } = await gather(inOneProject({ '5': ['a-commenter'], '6': manyCommenters(4) }));

    expect(commentCounts).toEqual({ '5': 1, '6': 4 });
  });

  /**
   * The page a batch carries has no cursor of its own — one document has one `$after` and this one
   * carries a hundred issues' connections — so an issue over it is asked again on its own. Without
   * that, a comment count comes back short with nothing said.
   */
  it('walks on for the issue whose comments overflowed the page the batch carried, and no other', async () => {
    const { commentCounts, documents } = await gather(inOneProject({ '5': manyCommenters(PAGE_SIZE + 3) }));

    expect(commentCounts).toEqual({ '5': PAGE_SIZE + 3, '6': 0 });
    expect(documents.filter((document) => document === issueCommentsQuery)).toHaveLength(1);
  });

  /**
   * The failure a batch is the only place for: a project that answers, without one of the issues it
   * was asked about. That issue publishes no comments rather than the comments of whichever record
   * the answer did carry.
   */
  it('leaves an issue the project answered without at no comments, rather than another issue\u2019s', async () => {
    const forgetting =
      (iid: string) =>
      (double: GitLabTransport): GitLabTransport => ({
        gql: async <T>(document: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> => {
          const answer = await double.gql<T>(document, variables, signal);
          if (document !== issueNotesQuery) {
            return answer;
          }
          const { project } = answer as IssueNotesResponse;
          return {
            project: { issues: { ...project?.issues, nodes: (project?.issues?.nodes ?? []).filter((node) => node.iid !== iid) } }, // prettier-ignore
          } as T;
        },
        rest: double.rest,
      });

    const { commentCounts } = await gather(
      inOneProject({ '5': ['a-commenter'], '6': ['another-commenter'] }),
      forgetting('6'),
    );

    expect(commentCounts).toEqual({ '5': 1, '6': 0 });
  });
});

/**
 * The two walks are per role and the issue list is not, so an issue the subject filed and was
 * then assigned comes back from both — and everything fetched about it on the way past is
 * fetched twice, for a second copy `transform` merges away.
 */
describe('an issue reached as both author and assignee', () => {
  const gather = async () => {
    const double = gitlabDouble({}, WORLD);
    const { transport, documents } = askedFor({
      // No world the double answers for holds an issue the subject both filed and was assigned —
      // it tells the two walks apart by which of the two an issue is. The assignee walk is
      // answered with the author walk's page, which is one issue, reached by both.
      gql: <T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> =>
        requestLabel({ gql: query }) === 'GQL (IssuesAsAssignee)'
          ? double.gql<T>(issueAuthoredQuery(EVERY_CAPABILITY), variables, signal)
          : double.gql<T>(query, variables, signal),
      rest: double.rest,
    });

    const published = await new IssueETLProcessor(
      permissiveDependencies({ instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year }, transport),
    ).process(undefined);

    return { published, documents };
  };

  it('has its comments asked for once', async () => {
    const { documents } = await gather();

    expect(documents.filter((document) => document === issueNotesQuery)).toHaveLength(1);
  });

  it('is still published carrying both of the roles that reached it', async () => {
    const { published } = await gather();

    expect(published.publicIssues).toHaveLength(1);
    expect(published.publicIssues[0].issueTypes).toEqual(['Authored', 'Assigned']);
  });
});

/**
 * Every issue needs its project twice over — once for the fields it publishes off it, and once for
 * the verdict that decides whether it may publish anything at all. Both halves go through the one
 * client, so the second reads what the first fetched.
 */
describe('the project an issue is in', () => {
  const gather = async () => {
    const { transport, documents, urls } = askedFor(gitlabDouble({}, WORLD));
    // Nothing stubbed: what the verdict looks up for itself is half of what is counted here.
    const dependencies = liveDependencies(transport, {
      instanceUrl: WORLD.instanceUrl,
      username: WORLD.username,
      year: WORLD.year,
    });

    const published = await new IssueETLProcessor(dependencies).process(undefined);

    return { published, documents, urls };
  };

  /**
   * Two issues, in two projects, so two lookups is one apiece. Both halves are counted: the client
   * reads a project over GraphQL and REST together, and a second cache would have shown up as a
   * second query with the REST count unmoved.
   */
  it('is asked for once, not once to extract the issue and again to reach a verdict', async () => {
    const { documents, urls } = await gather();
    const asProject = (label: string) => label.toLowerCase().includes('project');

    expect(documents.map((document) => requestLabel({ gql: document })).filter(asProject)).toEqual([
      'GQL (projectDetailsGid)',
      'GQL (projectDetailsGid)',
    ]);
    expect(urls.map((url) => requestLabel({ rest: url })).filter(asProject)).toEqual([
      'REST /projects/:project',
      'REST /projects/:project',
    ]);
  });

  it('still says which project each issue is in, and which group that is under', async () => {
    const { published } = await gather();

    expect(published.publicIssues).toMatchObject([
      { projectFullPath: 'open-group/open-project', projectName: 'Open Project', projectGroupFullPath: 'open-group' },
    ]);
    expect(published.privateIssues).toHaveLength(1);
  });
});
