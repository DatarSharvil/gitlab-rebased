import { describe, expect, it } from 'vitest';
import { GitLabApiClient, type GitLabTransport, PAGE_AFTER_A_TIMEOUT, wholeConnection } from '../client';
import {
  type IssueComments,
  type IssueCommentsResponse,
  type IssueNote,
  type IssueNotesResponse,
  issueCommentsQuery,
  issueNotesQuery,
} from '../issues/issue_fetch';
import { askedFor } from '../testing/asked_for';
import { batchesOver, failing, ISSUE_COMMENTS, slowRecord, timingOut } from '../testing/failing';
import { type DoubleOptions, gitlabDouble } from '../testing/gitlab_double';
import { silentLogger } from '../testing/silent_logger';
import { openProjects, WORLD, type World, type WorldIssue, type WorldProject } from '../testing/world';
import { type UserDetailsResponse, userDetailsQuery } from '../user_info/user_details_fetch';
import { askedByProject, askedInBatches, type BatchQuery, BY_IID, type ProjectQuery } from './batching';
import { ApiRequestError } from './request_failure';

interface IssueRef {
  readonly projectFullPath: string;
  readonly iid: string;
}

const [elsewhere] = openProjects(1, 'elsewhere');

const issueIn = (project: WorldProject, iid: string, noteAuthors: readonly string[] = []): WorldIssue => ({
  ...WORLD.openIssue,
  gid: `gid://gitlab/Issue/${project.id}${iid}`,
  iid,
  project,
  noteAuthors,
});

const recordOf = ({ project, iid }: WorldIssue): IssueRef => ({ projectFullPath: project.fullPath, iid });

const COMMENTS: ProjectQuery<IssueRef, IssueNotesResponse, IssueComments> = {
  atOnce: 2,
  projectOf: ({ projectFullPath }) => projectFullPath,
  ask: (fullPath, iids) => ({ query: issueNotesQuery, variables: { fullPath, iids } }),
  read: ({ project }) => project && (project.issues?.nodes ?? []),
  matchedBy: BY_IID,
};

interface Setup {
  readonly options?: DoubleOptions;
  readonly query?: (client: GitLabApiClient) => ProjectQuery<IssueRef, IssueNotesResponse, IssueComments>;
  readonly beside?: readonly IssueRef[];
  readonly through?: (transport: GitLabTransport) => GitLabTransport;
}

const askingAbout = async (
  issues: readonly WorldIssue[],
  { options = {}, query = () => COMMENTS, beside = [], through = (transport) => transport }: Setup = {},
) => {
  const world: World = { ...WORLD, projects: [...WORLD.projects, elsewhere], issues };
  const { transport, variables } = askedFor(through(gitlabDouble(options, world)));
  const said: string[] = [];
  const logger = { ...silentLogger(), info: (message: string) => said.push(message) };
  const client = new GitLabApiClient(logger, transport);
  const records = [...issues.map(recordOf), ...beside];

  const answered = await askedByProject({ client, logger }, query(client), records);
  const answers = records.map((record) =>
    answered.has(record) ? (answered.get(record)?.notes.nodes.length ?? 'missing') : 'skipped',
  );

  return { answers, variables, client, said, warned: logger.warnings };
};

describe('askedByProject', () => {
  it('asks each project by iid for no more of its records at once than the query carries', async () => {
    const issues = [
      issueIn(WORLD.openProject, '1'),
      issueIn(elsewhere, '2'),
      issueIn(WORLD.openProject, '3'),
      issueIn(WORLD.openProject, '4'),
    ];

    const { variables } = await askingAbout(issues);

    expect(variables).toEqual([
      { fullPath: WORLD.openProject.fullPath, iids: ['1', '3'] },
      { fullPath: WORLD.openProject.fullPath, iids: ['4'] },
      { fullPath: elsewhere.fullPath, iids: ['2'] },
    ]);
  });

  it('answers each record with the node of its own iid, and with nothing where the project left it out', async () => {
    const issues = [issueIn(WORLD.openProject, '1', ['one', 'two']), issueIn(WORLD.openProject, '3', ['three'])];

    const { answers } = await askingAbout(issues, {
      beside: [{ projectFullPath: WORLD.openProject.fullPath, iid: '9' }],
    });

    expect(answers).toEqual([2, 1, 'missing']);
  });

  it('skips the records of a project that answered with no project, counting each lookup and saying which', async () => {
    const issues = [
      issueIn(elsewhere, '1'),
      issueIn(elsewhere, '2'),
      issueIn(elsewhere, '3'),
      issueIn(WORLD.openProject, '4'),
    ];

    const { answers, client, said } = await askingAbout(issues, {
      options: { unreachable: [elsewhere] },
    });

    expect(answers).toEqual(['skipped', 'skipped', 'skipped', 0]);
    expect(client.unreachable.drain().absent).toBe(2);
    expect(said.filter((line) => line.includes('answered with no project'))).toEqual([
      expect.stringContaining('Skipping 2 records asked for in GQL (IssueNotes)'),
      expect.stringContaining('Skipping 1 record asked for in GQL (IssueNotes)'),
    ]);
  });

  it('asks again in halves where GitLab times out, down to one record at a time', async () => {
    const issues = ['1', '2', '3', '4'].map((iid) => issueIn(WORLD.openProject, iid, [`commenter-${iid}`]));

    const { answers, variables, warned } = await askingAbout(issues, {
      through: (transport) => timingOut(transport, batchesOver(1)),
      query: () => ({ ...COMMENTS, atOnce: 4 }),
    });

    expect(answers).toEqual([1, 1, 1, 1]);
    expect(variables.map(({ iids }) => (iids as string[]).length)).toEqual([4, 2, 2, 1, 1, 1, 1]);
    expect(warned[0]).toContain('GitLab timed out answering GQL (IssueNotes) for 4 records; asking for 2 at a time');
  });

  it('skips only the half of a split batch that answered with no project, and keeps the other', async () => {
    const issues = [issueIn(WORLD.openProject, '1'), issueIn(WORLD.openProject, '2')];
    const refusingTwo = (transport: GitLabTransport): GitLabTransport => ({
      ...transport,
      gql: <T>(document: string, variables: Record<string, unknown>, signal: AbortSignal) =>
        String(variables.iids) === '2'
          ? Promise.resolve({ project: null } as T)
          : transport.gql<T>(document, variables, signal),
    });

    const { answers, said } = await askingAbout(issues, {
      through: (transport) => refusingTwo(timingOut(transport, batchesOver(1))),
    });

    expect(answers).toEqual([0, 'skipped']);
    expect(said).toEqual([expect.stringContaining('Skipping 1 record asked for in GQL (IssueNotes)')]);
  });

  it('asks no smaller where GitLab refuses for any reason but a timeout', async () => {
    const issues = [issueIn(WORLD.openProject, '1'), issueIn(WORLD.openProject, '2')];
    const refusal = new ApiRequestError('Refused', { status: 200, graphQLErrors: [{ message: 'Refused', extensions: {} }] }); // biome-ignore format: one refusal a line

    const asking = askingAbout(issues, { through: (transport) => failing(transport, () => refusal) });

    await expect(asking).rejects.toThrow('Failed to fetch GQL (IssueNotes) after 1 attempts');
  });

  it('stops, naming the query, where GitLab times out on one record and the query cannot page it', async () => {
    const issues = [issueIn(WORLD.openProject, '1')];

    await expect(askingAbout(issues, { through: (transport) => timingOut(transport, batchesOver(0)) })).rejects.toThrow(
      'GitLab timed out answering GQL (IssueNotes)',
    );
  });

  it('pages the one record GitLab still times out on, and no other', async () => {
    const commenters = Array.from({ length: 12 }, (_, at) => `commenter-${at}`);
    const issues = [issueIn(WORLD.openProject, '1', commenters), issueIn(WORLD.openProject, '2', ['one'])];
    const slow = slowRecord(issues[0], 5, ISSUE_COMMENTS);
    const paging = (client: GitLabApiClient): ProjectQuery<IssueRef, IssueNotesResponse, IssueComments> => ({
      ...COMMENTS,
      pageAfterATimeout: async (fullPath, iid) => ({
        iid,
        notes: wholeConnection(
          await client.drainConnection<IssueCommentsResponse, IssueNote>(
            issueCommentsQuery,
            { fullPath, iid },
            (response) => response.project?.issue?.notes,
            PAGE_AFTER_A_TIMEOUT,
          ),
        ),
      }),
    });

    const { answers, variables } = await askingAbout(issues, {
      through: (transport) => timingOut(transport, slow),
      query: paging,
    });

    expect(answers).toEqual([12, 1]);
    expect(variables.filter(({ iid }) => iid !== undefined).every(({ iid }) => iid === '1')).toBe(true);
  });
});

describe('askedInBatches', () => {
  const PROFILES: BatchQuery<string, UserDetailsResponse, UserDetailsResponse['users']['nodes'][number]> = {
    atOnce: 3,
    ask: (usernames) => ({ query: userDetailsQuery, variables: { usernames, after: null } }),
    read: ({ users }) => users.nodes,
  };

  const profilesOf = async (usernames: readonly string[]) => {
    const { transport, variables } = askedFor(gitlabDouble({}, WORLD));
    const logger = silentLogger();
    const client = new GitLabApiClient(logger, transport);

    const nodes = await askedInBatches({ client, logger }, PROFILES, usernames);

    return { answered: nodes.map(({ username }) => username), asked: variables.map(({ usernames }) => usernames) };
  };

  const usernames = ['ada', 'grace', 'barbara', 'frances', 'radia'];

  it('asks for no more records at once than the query carries, and answers with every node', async () => {
    const { answered, asked } = await profilesOf(usernames);

    expect(answered).toEqual(usernames);
    expect(asked).toEqual([
      ['ada', 'grace', 'barbara'],
      ['frances', 'radia'],
    ]);
  });
});
