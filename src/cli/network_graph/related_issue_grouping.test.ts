import { describe, expect, it } from 'vitest';
import type { LinkedIssue } from './issue_links';
import { groupRelatedIssuesByProject, issueNodeGid, linkedIssueIdsFromLinks } from './related_issue_grouping';
import type { GitLabRelatedIssue } from './related_issues';

const relatedIssue = (id: number, projectId: number | null | undefined): GitLabRelatedIssue =>
  ({ id, iid: id, project_id: projectId, confidential: false }) as GitLabRelatedIssue;

describe('groupRelatedIssuesByProject', () => {
  it('groups issues under their project gid', () => {
    const { byProjectGid, skipped } = groupRelatedIssuesByProject([
      relatedIssue(1, 100),
      relatedIssue(2, 100),
      relatedIssue(3, 200),
    ]);

    expect(skipped).toEqual([]);
    expect([...byProjectGid.keys()]).toEqual(['gid://gitlab/Project/100', 'gid://gitlab/Project/200']);
    expect(byProjectGid.get('gid://gitlab/Project/100')).toHaveLength(2);
  });

  it('skips an issue with no project id instead of throwing', () => {
    const issues = [relatedIssue(1, 100), relatedIssue(2, undefined), relatedIssue(3, null)];

    expect(() => groupRelatedIssuesByProject(issues)).not.toThrow();

    const { byProjectGid, skipped } = groupRelatedIssuesByProject(issues);

    expect(skipped.map((issue) => issue.id)).toEqual([2, 3]);
    expect(byProjectGid.get('gid://gitlab/Project/100')).toHaveLength(1);
  });

  it('keeps the usable issues when one is unusable', () => {
    const { byProjectGid } = groupRelatedIssuesByProject([relatedIssue(1, undefined), relatedIssue(2, 300)]);

    expect(byProjectGid.get('gid://gitlab/Project/300')).toHaveLength(1);
  });

  it('has nothing to do with an empty response', () => {
    const { byProjectGid, skipped } = groupRelatedIssuesByProject([]);

    expect(byProjectGid.size).toBe(0);
    expect(skipped).toEqual([]);
  });
});

describe('issueNodeGid', () => {
  it('builds an Issue gid, not a Project one', () => {
    expect(issueNodeGid({ id: 42 })).toBe('gid://gitlab/Issue/42');
    expect(issueNodeGid({ id: 42 })).not.toContain('Project');
  });
});

describe('linkedIssueIdsFromLinks', () => {
  const link = (id: number, link_type = 'relates_to', issue_type = 'issue'): LinkedIssue => ({
    id,
    issue_type,
    link_type,
  });
  const inGraph = (ids: string[]) => (issueGid: string) => ids.includes(issueGid);

  it('keeps a relates_to link to an issue the graph already holds', () => {
    expect(linkedIssueIdsFromLinks([link(2)], 'gid://gitlab/Issue/1', inGraph(['gid://gitlab/Issue/2']))).toEqual([
      'gid://gitlab/Issue/2',
    ]);
  });

  it('drops a link whose target is not in the graph, so no edge dangles', () => {
    expect(linkedIssueIdsFromLinks([link(2)], 'gid://gitlab/Issue/1', inGraph([]))).toEqual([]);
  });

  // Epics and tasks share the issue table, so their ids key an Issue gid that means something else.
  it('drops a linked item that is not an issue', () => {
    for (const issueType of ['epic', 'task', 'objective', 'incident']) {
      expect(
        linkedIssueIdsFromLinks([link(2, 'relates_to', issueType)], 'gid://gitlab/Issue/1', () => true),
        `expected a ${issueType} to be dropped`,
      ).toEqual([]);
    }
  });

  // graph.ts draws an undirected edge, so a directional link would be rendered as a symmetric one.
  it('drops a link type other than relates_to', () => {
    for (const linkType of ['blocks', 'is_blocked_by']) {
      expect(
        linkedIssueIdsFromLinks([link(2, linkType)], 'gid://gitlab/Issue/1', () => true),
        `expected ${linkType} to be dropped`,
      ).toEqual([]);
    }
  });

  it('drops a self-link and de-duplicates repeats', () => {
    expect(
      linkedIssueIdsFromLinks(
        [link(1), link(2), link(2)],
        'gid://gitlab/Issue/1',
        inGraph(['gid://gitlab/Issue/1', 'gid://gitlab/Issue/2']),
      ),
    ).toEqual(['gid://gitlab/Issue/2']);
  });

  // Captured verbatim from gitlab.com on 31 Aug 2026: GET /projects/gitlab-org%2Fgitlab/issues/487062/links.
  it('keeps exactly the related issues out of a real API response', () => {
    const captured = [
      { id: 174654540, iid: 766, issue_type: 'issue', link_type: 'relates_to' },
      { id: 176611366, iid: 548, issue_type: 'issue', link_type: 'relates_to' },
      { id: 178090004, iid: 6220, issue_type: 'issue', link_type: 'blocks' },
      { id: 181712450, iid: 21134, issue_type: 'issue', link_type: 'relates_to' },
      { id: 185068881, iid: 21090, issue_type: 'epic', link_type: 'relates_to' },
    ];

    expect(linkedIssueIdsFromLinks(captured, 'gid://gitlab/Issue/1', () => true)).toEqual([
      'gid://gitlab/Issue/174654540',
      'gid://gitlab/Issue/176611366',
      'gid://gitlab/Issue/181712450',
    ]);
  });
});
