import { isCollaborator } from '../../figures/people';
import { sumBy } from '../../figures/sums';

interface CommentCount {
  author: string;
  numberOfComments: number;
}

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

export type InteractionDimension = 'all' | 'authored_merge_requests' | 'reviewed_merge_requests' | 'issues' | 'epics';

export type InteractionActivity = 'comments' | 'reviews_received' | 'reviews_given';

interface InteractionFilter {
  dimension: InteractionDimension;
  path: string;
}

interface Interaction {
  username: string;
  count: number;
}

export const RANKED_INTERACTIONS = 10;

const EVERYTHING = 'all';

const commentedOn = (
  sources: InteractionSources,
  dimension: InteractionDimension,
  reader?: string,
): { commentCounts: CommentCount[]; path: string }[] => {
  const within = (family: InteractionDimension) => dimension === EVERYTHING || dimension === family;
  const commented: { commentCounts: CommentCount[]; path: string }[] = [];

  if (within('authored_merge_requests')) {
    for (const mr of sources.publicAuthoredMergeRequests) {
      commented.push({ commentCounts: mr.commentCounts, path: mr.projectFullPath });
    }
  }
  if (within('reviewed_merge_requests')) {
    for (const mr of sources.publicReviewedMergeRequests) {
      if (dimension === EVERYTHING && mr.authorUsername === reader) continue;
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
      commented.push({ commentCounts: epic.commentCounts, path: epic.groupFullPath });
    }
  }

  return commented;
};

export const interactionPaths = (sources: InteractionSources, dimension: InteractionDimension): string[] =>
  [...new Set([EVERYTHING, ...commentedOn(sources, dimension).map(({ path }) => path)])].sort();

export const interactions = (
  sources: InteractionSources,
  activity: InteractionActivity,
  filter: InteractionFilter,
  reader: string,
): Interaction[] => {
  const under = (path: string) => filter.path === EVERYTHING || filter.path === path;
  const credits: Interaction[] = [];

  if (activity === 'comments') {
    for (const { commentCounts, path } of commentedOn(sources, filter.dimension, reader)) {
      if (under(path)) {
        credits.push(
          ...commentCounts.map((comment) => ({ username: comment.author, count: comment.numberOfComments })),
        );
      }
    }
  }

  if (activity === 'reviews_received') {
    for (const mr of sources.publicAuthoredMergeRequests) {
      if (under(mr.projectFullPath)) {
        credits.push(...mr.reviewerUsernames.map((username) => ({ username, count: 1 })));
      }
    }
  }

  if (activity === 'reviews_given') {
    for (const mr of sources.publicReviewedMergeRequests) {
      if (under(mr.projectFullPath)) {
        credits.push({ username: mr.authorUsername, count: 1 });
      }
    }
  }

  const counts = sumBy(
    credits.filter(({ username }) => isCollaborator(username, reader)),
    ({ username }) => username,
    ({ count }) => count,
  );

  return [...counts].sort(([, a], [, b]) => b - a).map(([username, count]) => ({ username, count }));
};
