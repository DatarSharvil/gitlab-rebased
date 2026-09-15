import { isCollaborator } from '../figures/people';

interface CommentCount {
  author: string;
  numberOfComments: number;
}

// A read shape, not the published schemas: a bucket satisfies it, and so does a projection to exactly these fields.
export interface InteractionSources {
  publicAuthoredMergeRequests: {
    projectFullPath: string;
    commentCounts: CommentCount[];
    reviewerUsernames: string[];
  }[];
  publicReviewedMergeRequests: { projectFullPath: string; commentCounts: CommentCount[]; authorUsername: string }[];
  publicIssueRecords: { projectFullPath: string; commentCounts: CommentCount[] }[];
  publicEpicRecords: { groupFullPath: string; commentCounts: CommentCount[] }[];
}

export type InteractionDimension = 'all' | 'merge_requests' | 'issues' | 'epics';

export type InteractionActivity = 'comments' | 'reviews_received' | 'reviews_given';

// `all` is either one unnarrowed.
export interface InteractionFilter {
  dimension: InteractionDimension;
  path: string;
}

export interface Interaction {
  username: string;
  count: number;
}

// Exported, not applied here: the list below the chart offers all of them and says how many that is.
export const RANKED_INTERACTIONS = 10;

const EVERYTHING = 'all';

const commentedOn = (
  sources: InteractionSources,
  dimension: InteractionDimension,
): { commentCounts: CommentCount[]; path: string }[] => {
  const within = (family: InteractionDimension) => dimension === EVERYTHING || dimension === family;
  const commented: { commentCounts: CommentCount[]; path: string }[] = [];

  if (within('merge_requests')) {
    for (const mr of [...sources.publicAuthoredMergeRequests, ...sources.publicReviewedMergeRequests]) {
      commented.push({ commentCounts: mr.commentCounts, path: mr.projectFullPath });
    }
  }
  if (within('issues')) {
    for (const issue of sources.publicIssueRecords) {
      commented.push({ commentCounts: issue.commentCounts, path: issue.projectFullPath });
    }
  }
  if (within('epics')) {
    for (const epic of sources.publicEpicRecords) {
      // GitLab draws group and project paths from one namespace, so no group path is ever a project path.
      commented.push({ commentCounts: epic.commentCounts, path: epic.groupFullPath });
    }
  }

  return commented;
};

// One walk with the tally below, so the paths the select offers are the paths the tally is over.
export const interactionPaths = (sources: InteractionSources, dimension: InteractionDimension): string[] =>
  [...new Set([EVERYTHING, ...commentedOn(sources, dimension).map(({ path }) => path)])].sort();

export const interactions = (
  sources: InteractionSources,
  activity: InteractionActivity,
  filter: InteractionFilter,
  reader: string,
): Interaction[] => {
  const counts = new Map<string, number>();
  const under = (path: string) => filter.path === EVERYTHING || filter.path === path;
  const credit = (username: string, count: number) => {
    if (isCollaborator(username, reader)) {
      counts.set(username, (counts.get(username) ?? 0) + count);
    }
  };

  if (activity === 'comments') {
    for (const { commentCounts, path } of commentedOn(sources, filter.dimension)) {
      if (under(path)) {
        for (const comment of commentCounts) {
          credit(comment.author, comment.numberOfComments);
        }
      }
    }
  }

  // A review is only ever a merge request's, so the family select narrows the comment tally alone.
  if (activity === 'reviews_received') {
    for (const mr of sources.publicAuthoredMergeRequests) {
      if (under(mr.projectFullPath)) {
        for (const reviewer of mr.reviewerUsernames) {
          credit(reviewer, 1);
        }
      }
    }
  }

  if (activity === 'reviews_given') {
    for (const mr of sources.publicReviewedMergeRequests) {
      if (under(mr.projectFullPath)) {
        credit(mr.authorUsername, 1);
      }
    }
  }

  return [...counts.entries()].sort(([, a], [, b]) => b - a).map(([username, count]) => ({ username, count }));
};
