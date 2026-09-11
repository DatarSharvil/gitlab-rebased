import { describe, expect, it } from 'vitest';
import {
  collaborationTotals,
  largestCollaboration,
  type ProjectCollaboration,
  projectCollaborations,
  type ReviewedCollaboration,
} from './reviewCollaborations';

const reviewedMR = (overrides: Partial<ReviewedCollaboration> = {}): ReviewedCollaboration => ({
  authorUsername: 'ada',
  commitCounts: [],
  projectId: 'p1',
  projectName: 'api-gateway',
  projectFullPath: 'acme/api-gateway',
  ...overrides,
});

const namesIn = (projects: ProjectCollaboration<ReviewedCollaboration>[]) =>
  projects.map((project) => [project.projectFullPath, project.mergeRequests.map((mr) => mr.collaborators)]);

describe('projectCollaborations', () => {
  it('names the author and every committer on a merge request the reader reviewed', () => {
    const projects = projectCollaborations(
      [reviewedMR({ authorUsername: 'ada', commitCounts: [{ author: 'grace', numberOfCommits: 2 }] })],
      'reader',
    );

    expect(namesIn(projects)).toEqual([['acme/api-gateway', [['ada', 'grace']]]]);
  });

  it('leaves out the reader and everybody the person test rules out', () => {
    const projects = projectCollaborations(
      [
        reviewedMR({
          authorUsername: 'ada',
          commitCounts: ['reader', 'gitlab-bot', 'project_3_bot', 'unknown', 'grace'].map((author) => ({
            author,
            numberOfCommits: 1,
          })),
        }),
      ],
      'reader',
    );

    expect(namesIn(projects)).toEqual([['acme/api-gateway', [['ada', 'grace']]]]);
  });

  // The person test says who is named, not which merge requests are read: a merge request a bot
  // opened is still one the reader reviewed.
  it('names the committers on a merge request nobody authored, and never the placeholder', () => {
    const projects = projectCollaborations(
      [reviewedMR({ authorUsername: 'unknown', commitCounts: [{ author: 'grace', numberOfCommits: 1 }] })],
      'reader',
    );

    expect(namesIn(projects)).toEqual([['acme/api-gateway', [['grace']]]]);
  });

  it('names nobody on a merge request the reader both wrote and reviewed', () => {
    const projects = projectCollaborations([reviewedMR({ authorUsername: 'reader' })], 'reader');

    expect(namesIn(projects)).toEqual([['acme/api-gateway', [[]]]]);
  });

  it('groups by project, busiest project first and busiest merge request first within it', () => {
    const quiet = reviewedMR({ projectId: 'p2', projectFullPath: 'acme/docs-site' });
    const projects = projectCollaborations(
      [
        quiet,
        reviewedMR({ authorUsername: 'ada' }),
        reviewedMR({ authorUsername: 'ada', commitCounts: [{ author: 'grace', numberOfCommits: 1 }] }),
      ],
      'reader',
    );

    expect(namesIn(projects)).toEqual([
      ['acme/api-gateway', [['ada', 'grace'], ['ada']]],
      ['acme/docs-site', [['ada']]],
    ]);
  });
});

describe('collaborationTotals', () => {
  it('counts the merge requests, the people across them, and the people per merge request', () => {
    const projects = projectCollaborations(
      [
        reviewedMR({ authorUsername: 'ada', commitCounts: [{ author: 'grace', numberOfCommits: 1 }] }),
        reviewedMR({ authorUsername: 'ada' }),
      ],
      'reader',
    );

    expect(collaborationTotals(projects)).toEqual({
      mergeRequests: 2,
      collaborators: 2,
      collaboratorsPerMergeRequest: 1.5,
    });
  });

  it('is zero people per merge request where there is no merge request, rather than a division by none', () => {
    expect(collaborationTotals([])).toEqual({
      mergeRequests: 0,
      collaborators: 0,
      collaboratorsPerMergeRequest: 0,
    });
  });
});

describe('largestCollaboration', () => {
  it('is the most people on any one merge request, which is how many bars the chart stacks', () => {
    const projects = projectCollaborations(
      [
        reviewedMR({ authorUsername: 'ada', commitCounts: [{ author: 'grace', numberOfCommits: 1 }] }),
        reviewedMR({ authorUsername: 'ada' }),
      ],
      'reader',
    );

    expect(largestCollaboration(projects)).toBe(2);
  });

  it('is zero where there is nothing to stack, rather than the maximum of nothing', () => {
    expect(largestCollaboration([])).toBe(0);
  });
});
