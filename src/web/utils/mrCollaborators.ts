import { isCollaborator } from '../figures/people';

/**
 * Who committed to the merge requests the MR collaborators island has in front of the reader,
 * lifted out of the island so a test can reach it: no island is mounted by any suite, so a fold
 * that counted the wrong population would be caught by nothing otherwise.
 */

/** What a collaborator is read off a merge request; everything else a record carries is for a nested list. */
export interface CommittedMergeRequest {
  authorUsername: string;
  commitCounts: { author: string; numberOfCommits: number }[];
}

/** Which of the reader's three merge request families the island is showing. */
export type MergeRequestRole = 'assigned' | 'authored' | 'reviewed';

/** One collaborator, with the merge requests they are credited through. */
export interface CommitCollaborator<MergeRequest> {
  username: string;
  commitCount: number;
  mergeRequests: MergeRequest[];
}

/**
 * How many collaborators the bar chart ranks. Exported rather than applied here, because the
 * sentence above the chart counts all of them — one fold, so the two cannot disagree.
 */
export const RANKED_COLLABORATORS = 10;

/**
 * Who one merge request credits, and with how many commits. On the family the reader reviewed that
 * is the author, whose work the review was of; on the other two it is everybody who committed to
 * somebody else's merge request.
 */
const creditedBy = (mr: CommittedMergeRequest, reader: string, role: MergeRequestRole): Map<string, number> => {
  const credited = new Map<string, number>();

  if (role === 'reviewed') {
    if (isCollaborator(mr.authorUsername, reader)) {
      const ownCommits = mr.commitCounts
        .filter((commit) => commit.author === mr.authorUsername)
        .reduce((total, commit) => total + commit.numberOfCommits, 0);
      credited.set(mr.authorUsername, ownCommits);
    }
    return credited;
  }

  for (const commit of mr.commitCounts) {
    if (commit.author !== mr.authorUsername && isCollaborator(commit.author, reader)) {
      credited.set(commit.author, (credited.get(commit.author) ?? 0) + commit.numberOfCommits);
    }
  }
  return credited;
};

/** Everybody those merge requests credit, busiest first, and each of the merge requests that did. */
export const commitCollaborators = <MergeRequest extends CommittedMergeRequest>(
  mergeRequests: MergeRequest[],
  reader: string,
  role: MergeRequestRole,
): CommitCollaborator<MergeRequest>[] => {
  const collaborators = new Map<string, CommitCollaborator<MergeRequest>>();

  for (const mr of mergeRequests) {
    for (const [username, commitCount] of creditedBy(mr, reader, role)) {
      const existing = collaborators.get(username);
      if (existing) {
        existing.commitCount += commitCount;
        existing.mergeRequests.push(mr);
      } else {
        collaborators.set(username, { username, commitCount, mergeRequests: [mr] });
      }
    }
  }

  return [...collaborators.values()].sort((a, b) => b.commitCount - a.commitCount);
};
