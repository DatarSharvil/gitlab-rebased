import { describe, expect, it } from 'vitest';
import { requestLabel } from '../run/request_failure';
import { askedFor } from '../testing/asked_for';
import { PAGE_SIZE } from '../testing/connections';
import { liveDependencies, permissiveDependencies } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type World } from '../testing/world';
import { IssueETLProcessor } from './issue_etl';
import { issueCommentsQuery, issueNotesQuery } from './issue_fetch';

describe('the comments a run asks for', () => {
  it.each([
    ['the batch', issueNotesQuery],
    ['the continuation that walks one issue\u2019s comments on', issueCommentsQuery],
  ])('asks for nothing else about a note, on %s', (_document, query) => {
    const document = query.replace(/\s+/g, ' ');

    expect(document).toContain('fragment CommentedBy on Note { internal author { username } }');
    expect(document).toContain('nodes { ...CommentedBy }');
  });
});

const gatherOver = async (world: World) => {
  const requests = askedFor(gitlabDouble({}, world));
  const dependencies = permissiveDependencies({}, requests.transport);

  const published = await new IssueETLProcessor(dependencies).process();
  return { published, warnings: dependencies.logger.warnings, ...requests };
};

/** The issue list is user-scoped, so projects it cannot read answer: 652 issues over 19, on one account. */
describe('when an issue is in a project the token cannot read', () => {
  it('asks nothing about its comments, and finishes the run', async () => {
    const { published, documents, warnings } = await gatherOver({
      ...WORLD,
      projects: [WORLD.openProject],
      issues: [WORLD.closedIssue],
    });

    expect(documents.filter((document) => document === issueNotesQuery)).toEqual([]);
    expect(published.privateIssues[0].commentCount).toBe(0);
    const report = warnings.filter((warning) => warning.startsWith('Could not read'));
    expect(report).toHaveLength(1);
    expect(report[0]).toContain('1 answered with no project or group');
  });
});

describe('the comments of the issues a run reached', () => {
  const inOneProject = (commentersByIid: Record<string, string[]> = {}): World => ({
    ...WORLD,
    issues: WORLD.issues.map((issue) => ({
      ...issue,
      project: WORLD.openProject,
      noteAuthors: commentersByIid[issue.iid] ?? [],
    })),
  });

  const manyCommenters = (count: number): string[] => Array.from({ length: count }, (_, index) => `commenter-${index}`);

  const gather = async (world: World) => {
    const { published, documents, variables } = await gatherOver(world);

    return {
      asked: variables.filter((_, at) => documents[at] === issueNotesQuery),
      documents,
      commentCounts: Object.fromEntries(published.publicIssues.map((issue) => [issue.iid, issue.commentCount])),
    };
  };

  it('asks one project about both of its issues by iid, rather than the API about each by id', async () => {
    const { asked } = await gather(inOneProject());

    expect(asked).toEqual([{ fullPath: 'open-group/open-project', iids: ['5', '6'] }]);
  });

  it('walks on for the issue whose comments overflowed the page the batch carried, and no other', async () => {
    const { commentCounts, documents } = await gather(inOneProject({ '5': manyCommenters(PAGE_SIZE + 3) }));

    expect(commentCounts).toEqual({ '5': PAGE_SIZE + 3, '6': 0 });
    expect(documents.filter((document) => document === issueCommentsQuery)).toHaveLength(1);
  });
});

describe('an issue reached as both author and assignee', () => {
  const gather = () => gatherOver({ ...WORLD, issues: [WORLD.openIssue, { ...WORLD.openIssue, variant: 'Assigned' }] });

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

describe('the project an issue is in', () => {
  const gather = async () => {
    const { transport, documents, urls } = askedFor(gitlabDouble({}, WORLD));
    const dependencies = liveDependencies(transport, {
      instanceUrl: WORLD.instanceUrl,
      username: WORLD.username,
      year: WORLD.year,
    });

    const published = await new IssueETLProcessor(dependencies).process();

    return { published, documents, urls };
  };

  it("is asked for once, in one batch with the other issues' projects, and not again to reach a verdict", async () => {
    const { documents, urls } = await gather();
    const asProject = (label: string) => label.toLowerCase().includes('project');

    expect(documents.map((document) => requestLabel({ gql: document })).filter(asProject)).toEqual([
      'GQL (projectDetailsGid)',
    ]);
    expect(urls.map((url) => requestLabel({ rest: url })).filter(asProject)).toEqual([
      'REST /projects/:project',
      'REST /projects/:project',
    ]);
  });

  it('still says which project each issue is in', async () => {
    const { published } = await gather();

    expect(published.publicIssues).toMatchObject([
      { projectFullPath: 'open-group/open-project', projectName: 'Open Project' },
    ]);
    expect(published.privateIssues).toHaveLength(1);
  });
});
