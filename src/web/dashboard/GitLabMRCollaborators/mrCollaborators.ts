import { isCollaborator, rankPeople } from '../../figures/people';
import { sumBy } from '../../figures/sums';

export interface CommittedMergeRequest {
  authorUsername: string;
  commitCounts: { author: string; numberOfCommits: number }[];
}

export type MergeRequestRole = 'assigned' | 'authored' | 'reviewed';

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
) =>
  rankPeople(
    mergeRequests.flatMap((mr) =>
      [...creditedBy(mr, reader, role)].map(([username, count]) => ({ username, count, item: mr })),
    ),
  ).map(({ username, count, items }) => ({ username, commitCount: count, mergeRequests: items }));
