import { isCollaborator, rankPeople } from '../../figures/people';

interface CommentCount {
  author: string;
  numberOfComments: number;
}

interface InteractionRecord {
  title: string;
  webUrl: string;
  commentCounts: CommentCount[];
}

export interface InteractionSources {
  publicAuthoredMergeRequests: (InteractionRecord & { projectFullPath: string; reviewerUsernames: string[] })[];
  publicReviewedMergeRequests: (InteractionRecord & { projectFullPath: string; authorUsername: string })[];
  publicIssueRecords: (InteractionRecord & { projectFullPath: string })[];
  publicEpicRecords: (InteractionRecord & { groupFullPath: string })[];
}

export type InteractionDimension = 'all' | 'authored_merge_requests' | 'reviewed_merge_requests' | 'issues' | 'epics';

export type InteractionActivity = 'comments' | 'reviews_received' | 'reviews_given';

interface InteractionFilter {
  dimension: InteractionDimension;
  path: string;
}

export const RANKED_INTERACTIONS = 10;

const EVERYTHING = 'all';

const commentedOn = (
  sources: InteractionSources,
  dimension: InteractionDimension,
  reader?: string,
): { record: InteractionRecord; path: string }[] => {
  const within = (family: InteractionDimension) => dimension === EVERYTHING || dimension === family;
  const commented: { record: InteractionRecord; path: string }[] = [];

  if (within('authored_merge_requests')) {
    for (const mr of sources.publicAuthoredMergeRequests) {
      commented.push({ record: mr, path: mr.projectFullPath });
    }
  }
  if (within('reviewed_merge_requests')) {
    for (const mr of sources.publicReviewedMergeRequests) {
      if (dimension === EVERYTHING && mr.authorUsername === reader) continue;
      commented.push({ record: mr, path: mr.projectFullPath });
    }
  }
  if (within('issues')) {
    for (const issue of sources.publicIssueRecords) {
      commented.push({ record: issue, path: issue.projectFullPath });
    }
  }
  if (within('epics')) {
    for (const epic of sources.publicEpicRecords) {
      commented.push({ record: epic, path: epic.groupFullPath });
    }
  }

  return commented;
};

export const interactionPaths = (sources: InteractionSources, dimension: InteractionDimension): string[] =>
  [...new Set([EVERYTHING, ...commentedOn(sources, dimension).map(({ path }) => path)])].sort();

const commentsBy = (record: InteractionRecord, username: string): number =>
  record.commentCounts.find((comment) => comment.author === username)?.numberOfComments ?? 0;

export const interactions = (
  sources: InteractionSources,
  activity: InteractionActivity,
  filter: InteractionFilter,
  reader: string,
) => {
  const under = (path: string) => filter.path === EVERYTHING || filter.path === path;
  const credits: { username: string; count: number; record: InteractionRecord }[] = [];

  if (activity === 'comments') {
    for (const { record, path } of commentedOn(sources, filter.dimension, reader)) {
      if (under(path)) {
        credits.push(
          ...record.commentCounts.map((comment) => ({
            username: comment.author,
            count: comment.numberOfComments,
            record,
          })),
        );
      }
    }
  }

  if (activity === 'reviews_received') {
    for (const mr of sources.publicAuthoredMergeRequests) {
      if (under(mr.projectFullPath)) {
        credits.push(...mr.reviewerUsernames.map((username) => ({ username, count: 1, record: mr })));
      }
    }
  }

  if (activity === 'reviews_given') {
    for (const mr of sources.publicReviewedMergeRequests) {
      if (under(mr.projectFullPath)) {
        credits.push({ username: mr.authorUsername, count: 1, record: mr });
      }
    }
  }

  const people = rankPeople(
    credits
      .filter(({ username }) => isCollaborator(username, reader))
      .map(({ username, count, record }) => {
        const comments = commentsBy(record, username);
        const conversation = comments > 0 && commentsBy(record, reader) > 0;
        return { username, count, item: { title: record.title, webUrl: record.webUrl, comments, conversation } };
      }),
  );

  for (const person of people) {
    person.items.sort((a, b) => b.comments - a.comments);
  }
  return people;
};
