import { describe, expect, it } from 'vitest';
import { bucket } from '../publishability/buckets';
import type { Classifier } from '../publishability/privacy';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import { EVERYTHING_PRIVATE, EVERYTHING_PUBLIC } from '../testing/classifier';
import { collectStrings } from '../testing/collect_strings';
import { withinBound } from '../testing/connections';
import {
  MERGE_REQUESTS,
  type MergeRequestWithInfo,
  mergeRequestsSchema,
  privateMergeRequestSchema,
} from './merge_request_bucketing';

const aMergeRequest = (overrides: Partial<MergeRequestWithInfo> = {}): MergeRequestWithInfo => ({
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

const bucketed = async (mergeRequests: MergeRequestWithInfo[], classifier: Classifier = EVERYTHING_PUBLIC) => {
  const { publicBucket, privateBucket } = await bucket(mergeRequests, MERGE_REQUESTS, classifier);

  return { publicMergeRequests: publicBucket, privateMergeRequests: privateBucket };
};

describe('MERGE_REQUESTS', () => {
  it('publishes an ordinary merge request from a public project', async () => {
    const { publicMergeRequests, privateMergeRequests } = await bucketed([aMergeRequest()]);

    expect(privateMergeRequests).toHaveLength(0);
    expect(publicMergeRequests).toHaveLength(1);
    expect(publicMergeRequests[0].title).toBe('An ordinary merge request title');
  });

  it('redacts one whose project is not public, even when the classifier says it is', async () => {
    const inPrivateProject = aMergeRequest({
      project: {
        name: 'Closed Project',
        visibility: 'private',
        fullPath: 'open-group/closed-project',
        id: 'gid://gitlab/Project/1',
        group: { fullPath: 'open-group', id: 'gid://gitlab/Group/1', visibility: 'public' },
      },
    });

    const { publicMergeRequests, privateMergeRequests } = await bucketed([inPrivateProject]);

    expect(publicMergeRequests).toHaveLength(0);
    expect(privateMergeRequests).toHaveLength(1);
    expect(collectStrings(privateMergeRequests)).not.toContain('open-group/closed-project');
  });

  it('records that a redacted merge request had a milestone without naming it', async () => {
    const info = { labels: withinBound([]), milestone: { title: '16.11 — Acquisition' } };

    const { privateMergeRequests } = await bucketed([aMergeRequest({ info })], EVERYTHING_PRIVATE);

    expect(privateMergeRequests[0].milestone).toBe(PRIVATE_MILESTONE);
    expect(collectStrings(privateMergeRequests)).not.toContain('16.11 — Acquisition');
  });

  it('reports no milestone on a redacted merge request that had none', async () => {
    const info = { labels: withinBound([]) };

    const { privateMergeRequests } = await bucketed([aMergeRequest({ info })], EVERYTHING_PRIVATE);

    expect(privateMergeRequests[0].milestone).toBeNull();
  });

  // A redacted project answers the commits walk with `project: null`, so a count taken off it reads zero.
  it('counts a redacted merge request\u2019s commits, which were never walked', async () => {
    const restricted = aMergeRequest({ commitCount: 7, commits: { nodes: [] } });

    const { privateMergeRequests } = await bucketed([restricted], EVERYTHING_PRIVATE);

    expect(privateMergeRequests[0].commitCount).toBe(7);
  });

  it('publishes no commits for one the API gives no count for', async () => {
    const { publicMergeRequests } = await bucketed([aMergeRequest({ commitCount: null })]);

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

    const { publicMergeRequests } = await bucketed([busy]);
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
});

describe('privateMergeRequestSchema', () => {
  it('carries whether there was a milestone, never which one', async () => {
    const { privateMergeRequests } = await bucketed([aMergeRequest()], EVERYTHING_PRIVATE);
    const withMilestone = (milestone: string | undefined) =>
      privateMergeRequestSchema.safeParse({ ...privateMergeRequests[0], milestone }).success;

    expect(withMilestone(PRIVATE_MILESTONE)).toBe(true);
    expect(withMilestone(undefined)).toBe(false);
    expect(withMilestone('16.11 — Acquisition')).toBe(false);
  });
});

describe('mergeRequestsSchema', () => {
  it('coerces a webUrl that is not an http(s) URL to an empty string', async () => {
    const { publicMergeRequests } = mergeRequestsSchema.parse(
      await bucketed([aMergeRequest({ webUrl: 'javascript:void(alert(origin))' })]),
    );

    expect(publicMergeRequests[0].webUrl).toBe('');
    expect(collectStrings(publicMergeRequests)).not.toContain('javascript:void(alert(origin))');
  });
});
