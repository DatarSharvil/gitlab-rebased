import { describe, expect, it } from 'vitest';
import { type LinkedIssue, linkedIssuesResponseSchema, linkedIssuesUrl, linkFromWorkItem } from './issue_links';
import type { LinkedWorkItemNode } from './queries/linked_issues';
import { linkedIssueIdsFromLinks } from './related_issue_grouping';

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

  // GitLab adds to this entity every release, so rejecting an undeclared field would fail a run over nothing.
  it('keeps a response carrying fields it does not declare', () => {
    expect(linkedIssuesResponseSchema.parse([{ ...link, title: 'anything', weight: 3 }])).toEqual([link]);
  });

  it('accepts an issue with no links', () => {
    expect(linkedIssuesResponseSchema.parse([])).toEqual([]);
  });

  // Each of the three is read unguarded, so an absence would drop the link silently.
  it.each(['id', 'issue_type', 'link_type'])('refuses a response missing %s', (field) => {
    const { [field]: _dropped, ...withoutField } = link as Record<string, unknown>;
    expect(() => linkedIssuesResponseSchema.parse([withoutField])).toThrow();
  });

  it('refuses an id that arrived as a string, which would build a gid that matches nothing', () => {
    expect(() => linkedIssuesResponseSchema.parse([{ ...link, id: '1' }])).toThrow();
  });
});

/** The nodes below are what gitlab.com answered on 2026-09-14, copied rather than constructed. */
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

  // The filter keeps `issue` alone, and no other work item type lower cases into it.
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
