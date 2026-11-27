import { isCollaborator, rankPeople } from '../../figures/people';
import { sumBy } from '../../figures/sums';

interface CommentCount {
  author: string;
  numberOfComments: number;
}

interface Commented {
  commentCounts: CommentCount[];
}

interface InteractionRecord extends Commented {
  title: string;
  webUrl: string;
}

export interface ExchangeSources<Linked = unknown> {
  publicAuthoredMergeRequests: (Linked & Commented & { reviewerUsernames: string[] })[];
  publicReviewedMergeRequests: (Linked & Commented & { authorUsername: string })[];
  publicIssueRecords: (Linked & Commented)[];
  publicEpicRecords: (Linked & Commented)[];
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

const EXCHANGES: InteractionActivity[] = ['comments', 'reviews_received', 'reviews_given'];

const commentedOn = <Linked>(
  sources: ExchangeSources<Linked>,
  dimension: InteractionDimension,
  reader?: string,
): (Linked & Commented)[] => {
  const within = (family: InteractionDimension) => dimension === EVERYTHING || dimension === family;

  return [
    ...(within('authored_merge_requests') ? sources.publicAuthoredMergeRequests : []),
    ...(within('reviewed_merge_requests')
      ? sources.publicReviewedMergeRequests.filter((mr) => !(dimension === EVERYTHING && mr.authorUsername === reader))
      : []),
    ...(within('issues') ? sources.publicIssueRecords : []),
    ...(within('epics') ? sources.publicEpicRecords : []),
  ];
};

const credits = <Linked>(
  sources: ExchangeSources<Linked>,
  activity: InteractionActivity,
  dimension: InteractionDimension,
  reader: string,
) => {
  const credited: { username: string; count: number; item: Linked & Commented }[] =
    activity === 'comments'
      ? commentedOn(sources, dimension, reader).flatMap((record) =>
          record.commentCounts.map((comment) => ({
            username: comment.author,
            count: comment.numberOfComments,
            item: record,
          })),
        )
      : activity === 'reviews_received'
        ? sources.publicAuthoredMergeRequests.flatMap((mr) =>
            mr.reviewerUsernames.map((username) => ({ username, count: 1, item: mr })),
          )
        : sources.publicReviewedMergeRequests.map((mr) => ({ username: mr.authorUsername, count: 1, item: mr }));

  return credited.filter(({ username }) => isCollaborator(username, reader));
};

const located = (sources: InteractionSources): ExchangeSources<InteractionRecord & { path: string }> => ({
  publicAuthoredMergeRequests: sources.publicAuthoredMergeRequests.map((mr) => ({ ...mr, path: mr.projectFullPath })),
  publicReviewedMergeRequests: sources.publicReviewedMergeRequests.map((mr) => ({ ...mr, path: mr.projectFullPath })),
  publicIssueRecords: sources.publicIssueRecords.map((issue) => ({ ...issue, path: issue.projectFullPath })),
  publicEpicRecords: sources.publicEpicRecords.map((epic) => ({ ...epic, path: epic.groupFullPath })),
});

export const interactionPaths = (sources: InteractionSources, dimension: InteractionDimension): string[] =>
  [...new Set([EVERYTHING, ...commentedOn(located(sources), dimension).map(({ path }) => path)])].sort();

const commentsBy = (record: Commented, username: string): number =>
  record.commentCounts.find((comment) => comment.author === username)?.numberOfComments ?? 0;

export const interactions = (
  sources: InteractionSources,
  activity: InteractionActivity,
  filter: InteractionFilter,
  reader: string,
) => {
  const people = rankPeople(
    credits(located(sources), activity, filter.dimension, reader)
      .filter(({ item }) => filter.path === EVERYTHING || item.path === filter.path)
      .map(({ username, count, item: record }) => {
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

export interface Together {
  comments: number;
  reviewsReceived: number;
  reviewsGiven: number;
  conversations: number;
}

export const together = (
  sources: InteractionSources,
  filter: InteractionFilter,
  reader: string,
  username: string,
): Together => {
  const theirs = (activity: InteractionActivity) =>
    interactions(sources, activity, filter, reader).find((person) => person.username === username);
  const commented = theirs('comments');

  return {
    comments: commented?.count ?? 0,
    reviewsReceived: theirs('reviews_received')?.count ?? 0,
    reviewsGiven: theirs('reviews_given')?.count ?? 0,
    conversations: commented?.items.filter((item) => item.conversation).length ?? 0,
  };
};

export interface Reciprocity {
  username: string;
  given: number;
  received: number;
}

export const reciprocity = (sources: ExchangeSources, reader: string): Reciprocity[] => {
  const people = new Map<string, Reciprocity>();
  const tally = (activity: InteractionActivity, side: 'given' | 'received') => {
    for (const { username, count } of credits(sources, activity, EVERYTHING, reader)) {
      const person = people.get(username) ?? { username, given: 0, received: 0 };
      person[side] += count;
      people.set(username, person);
    }
  };
  tally('reviews_given', 'given');
  tally('reviews_received', 'received');

  return [...people.values()].sort(
    (a, b) => b.given + b.received - (a.given + a.received) || a.username.localeCompare(b.username),
  );
};

export const exchanges = (sources: ExchangeSources, reader: string): { username: string; exchanges: number }[] =>
  [
    ...sumBy(
      EXCHANGES.flatMap((activity) => rankPeople(credits(sources, activity, EVERYTHING, reader))),
      (person) => person.username,
      (person) => person.count,
    ),
  ]
    .sort((a, b) => b[1] - a[1])
    .map(([username, count]) => ({ username, exchanges: count }));
