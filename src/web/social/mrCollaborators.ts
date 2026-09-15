import { isCollaborator } from '../figures/people';

export interface CommittedMergeRequest {
  authorUsername: string;
  commitCounts: { author: string; numberOfCommits: number }[];
}

export type MergeRequestRole = 'assigned' | 'authored' | 'reviewed';

export interface CommitCollaborator<MergeRequest> {
  username: string;
  commitCount: number;
  mergeRequests: MergeRequest[];
}

// Exported, not applied here: the sentence above the chart counts all of them, so the two cannot disagree.
export const RANKED_COLLABORATORS = 10;

const creditedBy = (mr: CommittedMergeRequest, reader: string, role: MergeRequestRole): Map<string, number> => {
  const credited = new Map<string, number>();

  // On a merge request the reader reviewed the collaborator is its author; elsewhere it is everyone but the author.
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
