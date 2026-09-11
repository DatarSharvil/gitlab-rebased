import { isCollaborator } from '../figures/people';

/**
 * Who the reader interacted with most, lifted out of the island so a test can reach it: no island
 * is mounted by any suite, so a fold that counted the wrong population would be caught by nothing
 * otherwise.
 */

interface CommentCount {
  author: string;
  numberOfComments: number;
}

/**
 * What this island reads of the four record families. Stated as what it reads rather than as the
 * published schemas, so a whole bucket satisfies it and a projection down to exactly these fields
 * satisfies it too — which is what lets the page hand over the fields it reads and no more.
 * `socialSources.ts` projects to this list.
 */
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

/** Which record family the reader has narrowed the island to. */
export type InteractionDimension = 'all' | 'merge_requests' | 'issues' | 'epics';

/** Which interaction they are ranking people by. */
export type InteractionActivity = 'comments' | 'reviews_received' | 'reviews_given';

/** The two selects above the chart. `all` is either one unnarrowed. */
export interface InteractionFilter {
  dimension: InteractionDimension;
  path: string;
}

/** One person, and how many of the chosen interactions they had with the reader. */
export interface Interaction {
  username: string;
  count: number;
}

/**
 * How many the chart ranks. Exported rather than applied here, because the list below the chart
 * offers all of them and says how many that is.
 */
export const RANKED_INTERACTIONS = 10;

const EVERYTHING = 'all';

/**
 * The comments on each record of the families the reader has narrowed to, and the path the record
 * hangs from — a project for a merge request or an issue, a group for an epic. One walk, so the
 * paths the select offers are the paths the tally is over.
 *
 * The two kinds of path share a list safely: GitLab draws group and project paths from one route
 * namespace, so no group path is ever a project path and one path names one thing.
 */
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
      commented.push({ commentCounts: epic.commentCounts, path: epic.groupFullPath });
    }
  }

  return commented;
};

/** Every project and group path the chosen family is counted under, and the option for all of them. */
export const interactionPaths = (sources: InteractionSources, dimension: InteractionDimension): string[] =>
  [...new Set([EVERYTHING, ...commentedOn(sources, dimension).map(({ path }) => path)])].sort();

/**
 * Who the reader interacted with most, by the chosen interaction: comments left on their work,
 * reviews of it, or reviews they gave. Busiest first.
 *
 * A review is only ever a merge request's, so the family select narrows the comment tally alone.
 */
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
