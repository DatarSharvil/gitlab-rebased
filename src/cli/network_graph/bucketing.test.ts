import { describe, expect, it } from 'vitest';
import type { Classifier } from '../publishability/privacy';
import {
  bucketGraph,
  type EpicRecord,
  type GraphRecords,
  type IssueRecord,
  type MergeRequestRecord,
} from './bucketing';
import { gitLabNetworkSchema } from './network_graph_etl';

const everythingPublic: Classifier = async () => ({ isPrivate: false, reason: 'public in this test' });
const everythingPrivate: Classifier = async () => ({ isPrivate: true, reason: 'private in this test' });

const anEpicRecord = (overrides: Partial<EpicRecord> = {}): EpicRecord => ({
  id: 'gid://gitlab/Epic/1',
  isDirectlyRelatedToUser: true,
  parentId: undefined,
  epicType: ['Authored'],
  title: 'An epic title',
  webUrl: 'https://gitlab.example.com/groups/open-group/-/epics/1',
  confidential: false,
  groupId: 'gid://gitlab/Group/1',
  ...overrides,
});

const anIssueRecord = (overrides: Partial<IssueRecord> = {}): IssueRecord => ({
  id: 'gid://gitlab/Issue/1',
  isDirectlyRelatedToUser: true,
  epicId: 'gid://gitlab/Epic/1',
  projectGid: 'gid://gitlab/Project/1',
  issueType: ['Assigned'],
  title: 'An issue title',
  webUrl: 'https://gitlab.example.com/open-group/open-project/-/issues/1',
  projectFullPath: 'open-group/open-project',
  linkedIssueIds: ['gid://gitlab/Issue/2'],
  confidential: false,
  iid: '1',
  projectGroupFullPath: 'open-group',
  ...overrides,
});

const aMergeRequestRecord = (overrides: Partial<MergeRequestRecord> = {}): MergeRequestRecord => ({
  id: 'gid://gitlab/MergeRequest/1',
  isDirectlyRelatedToUser: true,
  issueIds: ['gid://gitlab/Issue/1'],
  projectGid: 'gid://gitlab/Project/1',
  mrType: ['Authored'],
  title: 'A merge request title',
  webUrl: 'https://gitlab.example.com/open-group/open-project/-/merge_requests/1',
  projectFullPath: 'open-group/open-project',
  projectVisibility: 'public',
  projectGroupFullPath: 'open-group',
  ...overrides,
});

const records = (overrides: Partial<GraphRecords> = {}): GraphRecords => ({
  epics: [],
  issues: [],
  mergeRequests: [],
  ...overrides,
});

const everyFamily = () =>
  records({ epics: [anEpicRecord()], issues: [anIssueRecord()], mergeRequests: [aMergeRequestRecord()] });

describe('bucketGraph', () => {
  it('puts a confidential epic in the private bucket', async () => {
    const { graph } = await bucketGraph(records({ epics: [anEpicRecord({ confidential: true })] }), everythingPublic);

    expect(graph.epics[0]).toEqual({
      id: 'gid://gitlab/Epic/1',
      isDirectlyRelatedToUser: true,
      parentId: undefined,
      isPrivate: true,
      epicType: ['NA'],
    });
  });

  it('puts a confidential issue in the private bucket', async () => {
    const { graph } = await bucketGraph(records({ issues: [anIssueRecord({ confidential: true })] }), everythingPublic);

    expect(graph.issues[0]).toEqual({
      id: 'gid://gitlab/Issue/1',
      isPrivate: true,
      isDirectlyRelatedToUser: true,
      projectGid: 'gid://gitlab/Project/1',
      issueType: ['Assigned'],
      epicId: 'gid://gitlab/Epic/1',
    });
  });

  it('puts a merge request whose project is not public in the private bucket', async () => {
    const { graph } = await bucketGraph(
      records({ mergeRequests: [aMergeRequestRecord({ projectVisibility: 'private' })] }),
      everythingPublic,
    );

    expect(graph.mergeRequests[0]).toEqual({
      id: 'gid://gitlab/MergeRequest/1',
      isPrivate: true,
      isDirectlyRelatedToUser: true,
      projectGid: 'gid://gitlab/Project/1',
      issueIds: ['gid://gitlab/Issue/1'],
      mrType: ['Authored'],
    });
  });

  it('publishes both buckets of every family, in one array each', async () => {
    const someRedacted: Classifier = async (_kind, facts) => ({
      isPrivate: facts.confidential,
      reason: 'private in this test',
    });

    const { graph } = await bucketGraph(
      records({
        epics: [anEpicRecord({ id: 'gid://gitlab/Epic/1' }), anEpicRecord({ id: 'gid://gitlab/Epic/2' })],
        issues: [anIssueRecord({ confidential: true }), anIssueRecord({ id: 'gid://gitlab/Issue/9', iid: '9' })],
        mergeRequests: [aMergeRequestRecord({ projectVisibility: 'private' })],
      }),
      someRedacted,
    );

    expect(graph.epics.map(({ isPrivate }) => isPrivate)).toEqual([false, false]);
    expect(graph.issues.map(({ isPrivate }) => isPrivate).sort()).toEqual([false, true]);
    expect(graph.mergeRequests.map(({ isPrivate }) => isPrivate)).toEqual([true]);
  });

  it.each([
    ['an epic', () => records({ epics: [anEpicRecord({ confidential: true })] }), 'Epic'],
    ['an issue', () => records({ issues: [anIssueRecord({ confidential: true })] }), 'Issue'],
  ])('tells the classifier %s is confidential', async (_kind, given, noun) => {
    const asked: unknown[] = [];
    const recording: Classifier = async (kind, facts) => {
      asked.push([kind.noun, facts.confidential]);
      return { isPrivate: false, reason: 'public in this test' };
    };

    await bucketGraph(given(), recording);

    expect(asked).toEqual([[noun, true]]);
  });

  // A merge request has no confidentiality flag of its own, so it contributes a flat `false`.
  it('classifies each kind on the facts that kind hangs off', async () => {
    const asked: unknown[] = [];
    const recording: Classifier = async (kind, facts) => {
      asked.push([kind.noun, facts]);
      return { isPrivate: false, reason: 'public in this test' };
    };

    await bucketGraph(everyFamily(), recording);

    expect(asked).toEqual([
      ['Epic', { confidential: false, groupRef: 'gid://gitlab/Group/1' }],
      [
        'Issue',
        {
          confidential: false,
          projectPath: 'open-group/open-project',
          projectId: 'gid://gitlab/Project/1',
          groupRef: 'open-group',
        },
      ],
      [
        'MR',
        {
          confidential: false,
          projectPath: 'open-group/open-project',
          projectId: 'gid://gitlab/Project/1',
          groupRef: 'open-group',
        },
      ],
    ]);
  });

  it('names what it redacted and the reason the verdict gave, for the caller to log', async () => {
    const { redactions } = await bucketGraph(everyFamily(), everythingPrivate, { ref: (value) => String(value) });

    expect(redactions).toEqual([
      { subject: 'Epic gid://gitlab/Epic/1', reason: 'private in this test' },
      { subject: 'Issue open-group/open-project/1', reason: 'private in this test' },
      { subject: 'MR open-group/open-project/gid://gitlab/MergeRequest/1', reason: 'private in this test' },
    ]);
  });

  it('links a public-only issue to no issue the graph does not draw', async () => {
    const linked = { linkedIssueIds: ['gid://gitlab/Issue/2', 'gid://gitlab/Issue/3'] };
    const theOther = anIssueRecord({ id: 'gid://gitlab/Issue/2', iid: '2', linkedIssueIds: [] });
    const isLinked = anIssueRecord({ ...linked, epicId: undefined });

    const { graph } = await bucketGraph(records({ issues: [isLinked, theOther] }), everythingPublic, {
      publicOnly: true,
    });

    expect(graph.issues.map((issue) => 'linkedIssueIds' in issue && issue.linkedIssueIds)).toEqual([
      ['gid://gitlab/Issue/2'],
      [],
    ]);
  });

  it('returns a graph the published schema accepts, on either verdict', async () => {
    for (const classifier of [everythingPublic, everythingPrivate]) {
      const { graph } = await bucketGraph(everyFamily(), classifier);

      expect(gitLabNetworkSchema.safeParse(graph).success).toBe(true);
    }
  });
});
