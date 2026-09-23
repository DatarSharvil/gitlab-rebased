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

// The two below are the answers a classifier can give, so a test can hold one still and vary the facts.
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

  it('redacts on the verdict alone, with every raw fact saying public', async () => {
    const { graph } = await bucketGraph(everyFamily(), everythingPrivate);

    expect([graph.epics[0], graph.issues[0], graph.mergeRequests[0]]).toEqual([
      expect.objectContaining({ isPrivate: true }),
      expect.objectContaining({ isPrivate: true }),
      expect.objectContaining({ isPrivate: true }),
    ]);
  });

  it('carries the raw fact onto every public node, beside the verdict', async () => {
    const { graph } = await bucketGraph(everyFamily(), everythingPublic);

    expect(graph.epics[0]).toMatchObject({ isPrivate: false, confidential: false });
    expect(graph.issues[0]).toMatchObject({ isPrivate: false, confidential: false });
    expect(graph.mergeRequests[0]).toMatchObject({ isPrivate: false, projectVisibility: 'public' });
  });

  // A redacted node is still a node: an edge is drawn to it, and dropping it takes the other end with it.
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

  // `classify` redacts on `confidential` before it asks anything, so this is reached only if the flag got that far.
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
      ['Issue', { confidential: false, projectPath: 'open-group/open-project', groupRef: 'open-group' }],
      ['MR', { confidential: false, projectPath: 'open-group/open-project', groupRef: 'open-group' }],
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

  it('withholds the paths it names where the caller did not say the log may carry them', async () => {
    const { redactions } = await bucketGraph(everyFamily(), everythingPrivate);

    expect(redactions.map(({ subject }) => subject)).toEqual([
      'Epic gid://gitlab/Epic/1',
      'Issue <withheld>/1',
      'MR <withheld>/gid://gitlab/MergeRequest/1',
    ]);
  });

  // Told apart in the job log: a record the run may not publish, against a classifier that answered wrongly.
  it('blames the raw fact, not the verdict, when the two disagree', async () => {
    const { redactions } = await bucketGraph(
      records({
        epics: [anEpicRecord({ confidential: true })],
        mergeRequests: [aMergeRequestRecord({ projectVisibility: 'private' })],
      }),
      everythingPublic,
    );

    expect(redactions.map(({ reason }) => reason)).toEqual(['raw visibility facts', 'raw visibility facts']);
  });

  it('says nothing about a graph it published whole', async () => {
    const { redactions } = await bucketGraph(everyFamily(), everythingPublic);

    expect(redactions).toEqual([]);
  });

  it('returns a graph the published schema accepts, on either verdict', async () => {
    for (const classifier of [everythingPublic, everythingPrivate]) {
      const { graph } = await bucketGraph(everyFamily(), classifier);

      expect(gitLabNetworkSchema.safeParse(graph).success).toBe(true);
    }
  });
});
