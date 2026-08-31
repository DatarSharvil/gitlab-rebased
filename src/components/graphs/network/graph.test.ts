import { describe, expect, it } from 'vitest';
import type { Epic, Issue, MergeRequest } from '../../../shared/GitLabNetworkSchema';
import { computeGraphData } from './graph';

const publicIssue = (id: string, linkedIssueIds: string[] = []): Issue => ({
  isPrivate: false,
  isDirectlyRelatedToUser: true,
  id,
  iid: id,
  title: `Issue ${id}`,
  webUrl: `https://gitlab.example.com/open-group/open-project/-/issues/${id}`,
  projectGid: 'gid://gitlab/Project/1',
  projectFullPath: 'open-group/open-project',
  projectName: 'Open Project',
  issueType: ['NA'],
  linkedIssueIds,
});

const privateIssue = (id: string): Issue => ({
  isPrivate: true,
  isDirectlyRelatedToUser: true,
  id,
  projectGid: 'gid://gitlab/Project/1',
  issueType: ['NA'],
});

const issueLinks = (issues: Issue[]): string[] =>
  Object.values(computeGraphData({ epics: [] as Epic[], issues, mergeRequests: [] as MergeRequest[] }).edges)
    .filter((edge) => edge.source.startsWith('issue-') && edge.target.startsWith('issue-'))
    .map((edge) => [edge.source, edge.target].sort().join(' '))
    .sort();

describe('computeGraphData linked issue edges', () => {
  it('draws a symmetric pair once, not twice', () => {
    expect(issueLinks([publicIssue('2', ['9']), publicIssue('9', ['2'])])).toEqual(['issue-2 issue-9']);
  });

  // A private issue publishes no linkedIssueIds, so this pair exists on the public side only.
  // Ordering the two ids and drawing the greater one would drop it.
  it('draws a link to a private issue whose id sorts below the public one', () => {
    expect(issueLinks([publicIssue('9', ['2']), privateIssue('2')])).toEqual(['issue-2 issue-9']);
  });

  it('draws a link to a private issue whose id sorts above the public one', () => {
    expect(issueLinks([publicIssue('2', ['9']), privateIssue('9')])).toEqual(['issue-2 issue-9']);
  });

  // The id comparison this replaced refused a self-link as a side effect of the ordering.
  // computeGraphData is also called straight from stories and tests, which the ETL does not filter.
  it('draws no self-loop when an issue links to itself', () => {
    expect(issueLinks([publicIssue('1', ['1'])])).toEqual([]);
  });

  it('draws the real links of an issue that also links to itself', () => {
    expect(issueLinks([publicIssue('1', ['1', '2']), publicIssue('2', ['1'])])).toEqual(['issue-1 issue-2']);
  });

  it('draws nothing when an issue has no links', () => {
    expect(issueLinks([publicIssue('1'), publicIssue('2')])).toEqual([]);
  });

  it('draws each distinct pair once when an issue links to several', () => {
    expect(issueLinks([publicIssue('1', ['2', '3']), publicIssue('2', ['1']), publicIssue('3', ['1'])])).toEqual([
      'issue-1 issue-2',
      'issue-1 issue-3',
    ]);
  });
});
