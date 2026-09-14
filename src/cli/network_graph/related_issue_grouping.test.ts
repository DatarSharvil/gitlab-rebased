import { describe, expect, it } from 'vitest';
import {
  type LinkedIssue,
  type LinkedWorkItemNode,
  linkedIssuesResponseSchema,
  linkedIssuesUrl,
  linkFromWorkItem,
} from './queries/linked_issues';
import type { GitLabRelatedIssue } from './queries/related_issues_fetch';
import { groupRelatedIssuesByProject, issueNodeGid, linkedIssueIdsFromLinks } from './related_issue_grouping';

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

  // Epics and tasks are rows in the same table as issues, so their ids key an Issue gid that
  // means something else entirely.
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
  // The hand-built cases above invent the vocabulary; this one does not, so it pins the spelling
  // of `relates_to` and of the `issue` type to something the API actually returned — and it is the
  // same subject, and the same three kept ids, as the GraphQL response this route replaced.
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

describe('linkedIssuesUrl', () => {
  it('targets the instance the run was pointed at, not gitlab.com', () => {
    const url = linkedIssuesUrl('https://gitlab.example.com', 42, '7');
    expect(url).toBe('https://gitlab.example.com/api/v4/projects/42/issues/7/links');
    expect(url).not.toContain('gitlab.com/');
  });
});

describe('linkedIssuesResponseSchema', () => {
  const link = { id: 1, issue_type: 'issue', link_type: 'relates_to' };

  it('accepts the fields the filter reads', () => {
    expect(linkedIssuesResponseSchema.parse([link])).toEqual([link]);
  });

  // GitLab returns the whole issue entity here and adds to it every release, so rejecting an
  // undeclared field would fail a run over something nothing reads.
  it('keeps a response carrying fields it does not declare', () => {
    expect(linkedIssuesResponseSchema.parse([{ ...link, title: 'anything', weight: 3 }])).toEqual([link]);
  });

  it('accepts an issue with no links', () => {
    expect(linkedIssuesResponseSchema.parse([])).toEqual([]);
  });

  // Each of the three is read unguarded, so an absence would be `undefined` compared against a
  // string and drop the link silently rather than saying anything.
  it.each(['id', 'issue_type', 'link_type'])('refuses a response missing %s', (field) => {
    const { [field]: _dropped, ...withoutField } = link as Record<string, unknown>;
    expect(() => linkedIssuesResponseSchema.parse([withoutField])).toThrow();
  });

  it('refuses an id that arrived as a string, which would build a gid that matches nothing', () => {
    expect(() => linkedIssuesResponseSchema.parse([{ ...link, id: '1' }])).toThrow();
  });
});

/**
 * The two routes have to agree, and the double cannot prove it: it builds the connection's answer
 * out of the REST one, so a test driven through it round-trips this adapter rather than checking
 * it. The nodes below are what gitlab.com answered on 2026-09-14, copied rather than constructed.
 */
describe('linkFromWorkItem', () => {
  const node = (linkType: string, id: number, typeName: string): LinkedWorkItemNode => ({
    linkType,
    workItem: { id: `gid://gitlab/WorkItem/${id}`, workItemType: { name: typeName } },
  });

  it('answers what the REST route would have for the same link', () => {
    expect(linkFromWorkItem(node('is_blocked_by', 202806130, 'Issue'))).toEqual({
      id: 202806130,
      issue_type: 'issue',
      link_type: 'is_blocked_by',
    });
  });

  // The two spellings are not inverses of each other, and do not have to be: the filter keeps
  // `issue` alone, and no other work item type lower cases into it.
  it.each(['Epic', 'Task', 'Incident', 'Objective', 'Key Result'])(
    'answers a %s with a type the filter drops',
    (name) => {
      const link = linkFromWorkItem(node('relates_to', 7, name));

      expect(link?.issue_type).not.toBe('issue');
      expect(linkedIssueIdsFromLinks([link as LinkedIssue], 'gid://gitlab/Issue/1', () => true)).toEqual([]);
    },
  );

  // What a granular token gets, node by node, with no error anywhere to catch.
  it('drops a node the token was not allowed to read', () => {
    expect(linkFromWorkItem(null)).toBeUndefined();
  });

  it('drops a node whose work item the token was not allowed to read', () => {
    expect(linkFromWorkItem({ linkType: 'relates_to', workItem: null })).toBeUndefined();
  });
});
