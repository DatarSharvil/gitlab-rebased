import { isCollaborator } from '../figures/people';
import { sumBy } from '../figures/sums';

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

export const RANKED_COLLABORATORS = 10;

const creditedBy = (mr: CommittedMergeRequest, reader: string, role: MergeRequestRole): Map<string, number> => {
  if (role === 'reviewed') {
    if (!isCollaborator(mr.authorUsername, reader)) {
      return new Map();
    }
    const ownCommits = mr.commitCounts
      .filter((commit) => commit.author === mr.authorUsername)
      .reduce((total, commit) => total + commit.numberOfCommits, 0);
    return new Map([[mr.authorUsername, ownCommits]]);
  }

  return sumBy(
    mr.commitCounts.filter((commit) => commit.author !== mr.authorUsername && isCollaborator(commit.author, reader)),
    (commit) => commit.author,
    (commit) => commit.numberOfCommits,
  );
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
