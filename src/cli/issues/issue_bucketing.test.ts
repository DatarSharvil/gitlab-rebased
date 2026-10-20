import { describe, expect, it } from 'vitest';
import { bucket } from '../publishability/buckets';
import type { Classifier } from '../publishability/privacy';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import { EVERYTHING_PUBLIC } from '../testing/classifier';
import { collectStrings } from '../testing/collect_strings';
import { withinBound } from '../testing/connections';
import { ISSUES, issuesSchema, privateIssueSchema, publicIssueSchema } from './issue_bucketing';
import type { Issue, Project } from './issue_fetch';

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
  // The API returns a bare database id here.
  projectId: '1',
  blockedByIssues: { nodes: [] },
  labels: withinBound([]),
  notes: { nodes: [] },
  project: publicProject,
  author: { username: 'author' },
  assignees: withinBound([]),
  ...overrides,
});

const bucketed = async (issues: Issue[], classifier: Classifier = EVERYTHING_PUBLIC) => {
  const authored = issues.map((issue) => ({ ...issue, issueTypes: ['Authored' as const] }));
  const { publicBucket, privateBucket } = await bucket(authored, ISSUES, classifier);

  return { publicIssues: publicBucket, privateIssues: privateBucket };
};

describe('publicIssueSchema', () => {
  it('rejects a record whose confidential flag is set', async () => {
    const { publicIssues } = await bucketed([anIssue()]);

    expect(publicIssueSchema.safeParse({ ...publicIssues[0], confidential: true }).success).toBe(false);
  });
});

describe('ISSUES', () => {
  it('publishes an ordinary issue from a public project', async () => {
    const { publicIssues, privateIssues } = await bucketed([anIssue()]);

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

    const { publicIssues, privateIssues } = await bucketed([confidential]);

    expect(publicIssues).toHaveLength(0);
    expect(privateIssues).toHaveLength(1);
    expect(privateIssues[0].issueId).toBe('gid://gitlab/Issue/200');
  });

  it('redacts an issue whose project is not public, even when the classifier says it is', async () => {
    const closedProject = anIssue({
      id: 'gid://gitlab/Issue/300',
      title: 'An issue in a closed project',
      project: { ...publicProject, fullPath: 'closed-group/closed-project', visibility: 'private' },
    });

    const { publicIssues, privateIssues } = await bucketed([closedProject]);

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

    const { publicIssues, privateIssues } = await bucketed([closedGroup]);

    expect(publicIssues).toHaveLength(0);
    expect(privateIssues).toHaveLength(1);

    const published = collectStrings(publicIssues);
    expect(published).not.toContain('An issue in a closed group');
    expect(published).not.toContain('closed-group');
  });

  it('publishes that an issue has an epic', async () => {
    const { publicIssues } = await bucketed([anIssue({ epic: { id: 'gid://gitlab/Epic/9' } })]);

    expect(publicIssues).toHaveLength(1);
    expect(publicIssues[0].hasEpic).toBe(true);
  });

  it('reports an issue as blocked without publishing anything about what blocks it', async () => {
    const blocked = anIssue({
      blockedByIssues: { nodes: [{ id: 'gid://gitlab/Issue/300' }] },
    });

    const { publicIssues } = await bucketed([blocked]);

    expect(publicIssues).toHaveLength(1);
    expect(publicIssues[0].hasBlockingIssues).toBe(true);
    expect(collectStrings(publicIssues)).not.toContain('gid://gitlab/Issue/300');
  });

  it('publishes an issue from an instance that answers for none of the enterprise fields', async () => {
    const fromCommunityEdition = anIssue({ weight: undefined, blockedByIssues: undefined, epic: undefined });

    const { publicIssues } = await bucketed([fromCommunityEdition]);

    expect(publicIssues).toHaveLength(1);
    expect(publicIssues[0].weight).toBeNull();
    expect(publicIssues[0].hasBlockingIssues).toBe(false);
    expect(publicIssues[0].hasEpic).toBe(false);
    expect(publicIssueSchema.safeParse(publicIssues[0]).success).toBe(true);
  });

  it('names an absent author rather than publishing nothing for it', async () => {
    const { publicIssues } = await bucketed([anIssue({ author: undefined })]);

    expect(publicIssues).toHaveLength(1);
    expect(publicIssues[0].authorUsername).toBe('unknown');
    expect(publicIssueSchema.safeParse(publicIssues[0]).success).toBe(true);
  });

  it('buckets a redacted milestone rather than publishing its title', async () => {
    const confidential = anIssue({
      confidential: true,
      milestone: { title: 'A confidential milestone title' },
    });

    const { privateIssues } = await bucketed([confidential]);

    expect(privateIssues).toHaveLength(1);
    expect(privateIssues[0].milestone).toBe(PRIVATE_MILESTONE);
    expect(collectStrings(privateIssues)).not.toContain('A confidential milestone title');
  });

  it('leaves a redacted issue with no milestone at null rather than inventing a bucket', async () => {
    const { privateIssues } = await bucketed([anIssue({ confidential: true, milestone: null })]);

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

    const { privateIssues } = await bucketed([confidential]);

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

    const { publicIssues } = await bucketed([discussed]);
    const [issue] = publicIssues;

    expect(issue.commentCount).toBe(1);
    expect(issue.commentCounts).toEqual([{ author: 'a-public-commenter', numberOfComments: 1 }]);
    expect(collectStrings(publicIssues)).not.toContain('a-member');
  });

  it('redacts an issue whose project cannot be resolved instead of dropping it', async () => {
    const { publicIssues, privateIssues } = await bucketed([anIssue({ project: undefined })]);

    expect(publicIssues).toHaveLength(0);
    expect(privateIssues).toHaveLength(1);
    expect(privateIssues[0].projectId).toBe('gid://gitlab/Project/1');
    expect(collectStrings(privateIssues)).not.toContain('An ordinary issue title');
  });
});

describe('privateIssueSchema', () => {
  it('rejects a milestone that is not the bucket', async () => {
    const { privateIssues } = await bucketed([anIssue({ confidential: true })]);

    expect(privateIssueSchema.safeParse({ ...privateIssues[0], milestone: '17.6' }).success).toBe(false);
  });
});

describe('issuesSchema', () => {
  it('coerces a webUrl that is not an http(s) URL to an empty string', async () => {
    const { publicIssues } = issuesSchema.parse(
      await bucketed([anIssue({ webUrl: 'javascript:void(alert(origin))' })]),
    );

    expect(publicIssues[0].webUrl).toBe('');
    expect(collectStrings(publicIssues)).not.toContain('javascript:void(alert(origin))');
  });
});
