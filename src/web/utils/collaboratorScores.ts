import { isCollaborator } from '../figures/people';

/**
 * How closely the reader worked with each of their collaborators, the three axes the radar plots
 * them on, lifted out of the island so a test can reach it: no island is mounted by any suite, so a
 * fold that counted the wrong population would be caught by nothing otherwise.
 */

/** What the radar reads of a merge request the reader authored: three ways somebody took part in it. */
export interface AuthoredCollaboration {
  reviewerUsernames: string[];
  commitCounts: { author: string; numberOfCommits: number }[];
  commentCounts: { author: string; numberOfComments: number }[];
}

/** One collaborator's three axes, and the score the leading few are picked by. */
export interface CollaboratorScore {
  username: string;
  reviews: number;
  coauthored: number;
  comments: number;
  total: number;
}

/** How many collaborators the radar plots. */
const RADAR_COLLABORATORS = 5;

/** A review is a whole pass over somebody's work, where a commit or a comment is one contribution. */
const REVIEW_WEIGHT = 2;

/**
 * The reader's closest collaborators, by reviews exchanged, commits co-authored and comments left.
 *
 * A review counts either way round: somebody who reviewed the reader's merge request and somebody
 * whose merge request the reader reviewed are both on the same axis.
 */
export const topCollaborators = (
  authoredMergeRequests: AuthoredCollaboration[],
  reviewedMergeRequests: { authorUsername: string }[],
  reader: string,
): CollaboratorScore[] => {
  const scores = new Map<string, { reviews: number; coauthored: number; comments: number }>();
  const scoreFor = (username: string) => {
    const existing = scores.get(username) ?? { reviews: 0, coauthored: 0, comments: 0 };
    scores.set(username, existing);
    return existing;
  };

  for (const mr of authoredMergeRequests) {
    for (const reviewer of mr.reviewerUsernames) {
      if (isCollaborator(reviewer, reader)) {
        scoreFor(reviewer).reviews += 1;
      }
    }
    for (const commit of mr.commitCounts) {
      if (isCollaborator(commit.author, reader)) {
        scoreFor(commit.author).coauthored += commit.numberOfCommits;
      }
    }
    for (const comment of mr.commentCounts) {
      if (isCollaborator(comment.author, reader)) {
        scoreFor(comment.author).comments += comment.numberOfComments;
      }
    }
  }

  for (const mr of reviewedMergeRequests) {
    if (isCollaborator(mr.authorUsername, reader)) {
      scoreFor(mr.authorUsername).reviews += 1;
    }
  }

  return [...scores.entries()]
    .map(([username, score]) => ({
      username,
      ...score,
      total: score.reviews * REVIEW_WEIGHT + score.coauthored + score.comments,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, RADAR_COLLABORATORS);
};
