import { describe, expect, it } from 'vitest';
import type { GitLabRelatedIssue } from './queries/related_issues_fetch';
import {
  groupRelatedIssuesByProject,
  issueNodeGid,
  type LinkedWorkItemNode,
  linkedIssueIdsFromWorkItems,
  workItemGidToIssueGid,
} from './related_issue_grouping';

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

describe('workItemGidToIssueGid', () => {
  it('rewrites the type segment and keeps the id', () => {
    expect(workItemGidToIssueGid('gid://gitlab/WorkItem/42')).toBe('gid://gitlab/Issue/42');
  });

  it('refuses a gid that is not a work item, rather than mangling it', () => {
    expect(workItemGidToIssueGid('gid://gitlab/Epic/42')).toBeUndefined();
    expect(workItemGidToIssueGid('gid://gitlab/Issue/42')).toBeUndefined();
    expect(workItemGidToIssueGid('gid://gitlab/WorkItem/not-a-number')).toBeUndefined();
    expect(workItemGidToIssueGid('42')).toBeUndefined();
  });
});

describe('linkedIssueIdsFromWorkItems', () => {
  const node = (id: string, linkType = 'relates_to', typeName = 'Issue'): LinkedWorkItemNode => ({
    linkType,
    workItem: { id, workItemType: { name: typeName } },
  });
  const inGraph = (ids: string[]) => (issueGid: string) => ids.includes(issueGid);

  it('keeps a relates_to link to an issue the graph already holds', () => {
    expect(
      linkedIssueIdsFromWorkItems(
        [node('gid://gitlab/WorkItem/2')],
        'gid://gitlab/Issue/1',
        inGraph(['gid://gitlab/Issue/2']),
      ),
    ).toEqual(['gid://gitlab/Issue/2']);
  });

  it('drops a link whose target is not in the graph, so no edge dangles', () => {
    expect(linkedIssueIdsFromWorkItems([node('gid://gitlab/WorkItem/2')], 'gid://gitlab/Issue/1', inGraph([]))).toEqual(
      [],
    );
  });

  it('drops a work item that is not an issue', () => {
    for (const typeName of ['Epic', 'Task', 'Objective']) {
      expect(
        linkedIssueIdsFromWorkItems(
          [node('gid://gitlab/WorkItem/2', 'relates_to', typeName)],
          'gid://gitlab/Issue/1',
          inGraph(['gid://gitlab/Issue/2']),
        ),
        `expected a ${typeName} to be dropped`,
      ).toEqual([]);
    }
  });

  // graph.ts draws an undirected edge, so a directional link would be rendered as a symmetric one.
  it('drops a link type other than relates_to', () => {
    for (const linkType of ['blocks', 'is_blocked_by']) {
      expect(
        linkedIssueIdsFromWorkItems(
          [node('gid://gitlab/WorkItem/2', linkType)],
          'gid://gitlab/Issue/1',
          inGraph(['gid://gitlab/Issue/2']),
        ),
        `expected ${linkType} to be dropped`,
      ).toEqual([]);
    }
  });

  // Captured verbatim from gitlab.com on 31 Aug 2026: gitlab-org/gitlab#487062. The hand-built
  // cases above invent the vocabulary; this one does not, so it is what pins the spelling of
  // `relates_to` and of the `Issue` type name to something the API actually returned.
  it('keeps exactly the related issues out of a real API response', () => {
    const captured = {
      nodes: [
        { linkType: 'relates_to', workItem: { id: 'gid://gitlab/WorkItem/185068881', workItemType: { name: 'Epic' } } },
        {
          linkType: 'relates_to',
          workItem: { id: 'gid://gitlab/WorkItem/181712450', workItemType: { name: 'Issue' } },
        },
        { linkType: 'blocks', workItem: { id: 'gid://gitlab/WorkItem/178090004', workItemType: { name: 'Issue' } } },
        {
          linkType: 'relates_to',
          workItem: { id: 'gid://gitlab/WorkItem/176611366', workItemType: { name: 'Issue' } },
        },
        {
          linkType: 'relates_to',
          workItem: { id: 'gid://gitlab/WorkItem/174654540', workItemType: { name: 'Issue' } },
        },
      ],
    };

    expect(linkedIssueIdsFromWorkItems(captured.nodes, 'gid://gitlab/Issue/1', () => true)).toEqual([
      'gid://gitlab/Issue/181712450',
      'gid://gitlab/Issue/176611366',
      'gid://gitlab/Issue/174654540',
    ]);
  });

  it('drops a self-link and de-duplicates repeats', () => {
    expect(
      linkedIssueIdsFromWorkItems(
        [node('gid://gitlab/WorkItem/1'), node('gid://gitlab/WorkItem/2'), node('gid://gitlab/WorkItem/2')],
        'gid://gitlab/Issue/1',
        inGraph(['gid://gitlab/Issue/1', 'gid://gitlab/Issue/2']),
      ),
    ).toEqual(['gid://gitlab/Issue/2']);
  });
});
