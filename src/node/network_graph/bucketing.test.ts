import { describe, expect, it } from 'vitest';
import type { Classifier } from '../privacy';
import {
  bucketNetworkGraph,
  type EpicRecord,
  type GraphRecords,
  type IssueRecord,
  type MergeRequestRecord,
} from './bucketing';
import { gitLabNetworkSchema } from './network_graph_etl';

// The bucketing runs on records alone: no file staged on disk, no transport, and a classifier
// that is a function. The two below are the answers a classifier can give, so a test can hold
// one still and vary the record's own facts against it.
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

describe('bucketNetworkGraph', () => {
  it('puts a confidential epic in the private bucket', async () => {
    const { graph } = await bucketNetworkGraph(
      records({ epics: [anEpicRecord({ confidential: true })] }),
      everythingPublic,
    );

    expect(graph.epics[0]).toEqual({
      id: 'gid://gitlab/Epic/1',
      isDirectlyRelatedToUser: true,
      parentId: undefined,
      isPrivate: true,
      epicType: ['NA'],
    });
  });

  it('puts a confidential issue in the private bucket', async () => {
    const { graph } = await bucketNetworkGraph(
      records({ issues: [anIssueRecord({ confidential: true })] }),
      everythingPublic,
    );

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
    const { graph } = await bucketNetworkGraph(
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
    const { graph } = await bucketNetworkGraph(
      records({
        epics: [anEpicRecord()],
        issues: [anIssueRecord()],
        mergeRequests: [aMergeRequestRecord()],
      }),
      everythingPrivate,
    );

    expect([graph.epics[0], graph.issues[0], graph.mergeRequests[0]]).toEqual([
      expect.objectContaining({ isPrivate: true }),
      expect.objectContaining({ isPrivate: true }),
      expect.objectContaining({ isPrivate: true }),
    ]);
  });

  it('carries the raw fact onto every public node, beside the verdict', async () => {
    const { graph } = await bucketNetworkGraph(
      records({
        epics: [anEpicRecord()],
        issues: [anIssueRecord()],
        mergeRequests: [aMergeRequestRecord()],
      }),
      everythingPublic,
    );

    expect(graph.epics[0]).toMatchObject({ isPrivate: false, confidential: false });
    expect(graph.issues[0]).toMatchObject({ isPrivate: false, confidential: false });
    expect(graph.mergeRequests[0]).toMatchObject({ isPrivate: false, projectVisibility: 'public' });
  });

  // What the classifier is handed is the other half of the redaction: `classify` redacts on
  // `confidential` before it asks anything, which is only reached if the flag gets that far.
  it.each([
    ['an epic', () => records({ epics: [anEpicRecord({ confidential: true })] }), 'Epic'],
    ['an issue', () => records({ issues: [anIssueRecord({ confidential: true })] }), 'Issue'],
  ])('tells the classifier %s is confidential', async (_kind, given, noun) => {
    const asked: unknown[] = [];
    const recording: Classifier = async (kind, facts) => {
      asked.push([kind.noun, facts.confidential]);
      return { isPrivate: false, reason: 'public in this test' };
    };

    await bucketNetworkGraph(given(), recording);

    expect(asked).toEqual([[noun, true]]);
  });

  // A merge request has no confidentiality flag of its own, so it contributes a flat `false`.
  it('classifies each kind on the facts that kind hangs off', async () => {
    const asked: unknown[] = [];
    const recording: Classifier = async (kind, facts) => {
      asked.push([kind.noun, facts]);
      return { isPrivate: false, reason: 'public in this test' };
    };

    await bucketNetworkGraph(
      records({ epics: [anEpicRecord()], issues: [anIssueRecord()], mergeRequests: [aMergeRequestRecord()] }),
      recording,
    );

    expect(asked).toEqual(
      expect.arrayContaining([
        ['Epic', { confidential: false, groupRef: 'gid://gitlab/Group/1' }],
        ['Issue', { confidential: false, projectPath: 'open-group/open-project', groupRef: 'open-group' }],
        ['MR', { confidential: false, projectPath: 'open-group/open-project', groupRef: 'open-group' }],
      ]),
    );
  });

  it('names what it redacted and the reason the verdict gave, for the caller to log', async () => {
    const { redacted } = await bucketNetworkGraph(
      records({
        epics: [anEpicRecord()],
        issues: [anIssueRecord()],
        mergeRequests: [aMergeRequestRecord()],
      }),
      everythingPrivate,
    );

    expect(redacted).toEqual([
      { subject: 'Epic gid://gitlab/Epic/1', reason: 'private in this test' },
      { subject: 'Issue open-group/open-project/1', reason: 'private in this test' },
      { subject: 'MR open-group/open-project/gid://gitlab/MergeRequest/1', reason: 'private in this test' },
    ]);
  });

  // The two causes want telling apart in the job log: one is a record the run may not publish,
  // the other a classifier that answered wrongly about one it may.
  it('blames the raw fact, not the verdict, when the two disagree', async () => {
    const { redacted } = await bucketNetworkGraph(
      records({
        epics: [anEpicRecord({ confidential: true })],
        mergeRequests: [aMergeRequestRecord({ projectVisibility: 'private' })],
      }),
      everythingPublic,
    );

    expect(redacted.map(({ reason }) => reason)).toEqual(['raw visibility facts', 'raw visibility facts']);
  });

  it('says nothing about a graph it published whole', async () => {
    const { redacted } = await bucketNetworkGraph(
      records({ epics: [anEpicRecord()], issues: [anIssueRecord()], mergeRequests: [aMergeRequestRecord()] }),
      everythingPublic,
    );

    expect(redacted).toEqual([]);
  });

  it('returns a graph the published schema accepts, on either verdict', async () => {
    for (const classifier of [everythingPublic, everythingPrivate]) {
      const { graph } = await bucketNetworkGraph(
        records({ epics: [anEpicRecord()], issues: [anIssueRecord()], mergeRequests: [aMergeRequestRecord()] }),
        classifier,
      );

      expect(gitLabNetworkSchema.safeParse(graph).success).toBe(true);
    }
  });
});
