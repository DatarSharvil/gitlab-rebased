import { MONTH_ABBREVIATIONS } from '../../components/months';
import { isCollaborator, rankPeople } from '../../figures/people';
import { sum, sumBy } from '../../figures/sums';

export interface CommittedMergeRequest {
  authorUsername: string;
  commitCounts: { author: string; numberOfCommits: number }[];
  mergedAt?: string | null;
}

export type MergeRequestRole = 'assigned' | 'authored' | 'reviewed';

export const RANKED_COLLABORATORS = 10;

const creditedBy = (mr: CommittedMergeRequest, reader: string, role: MergeRequestRole): Map<string, number> => {
  if (role === 'reviewed') {
    if (!isCollaborator(mr.authorUsername, reader)) {
      return new Map();
    }
    const ownCommits = sum(
      mr.commitCounts.filter((commit) => commit.author === mr.authorUsername).map((commit) => commit.numberOfCommits),
    );
    return new Map([[mr.authorUsername, ownCommits]]);
  }

  return sumBy(
    mr.commitCounts.filter((commit) => commit.author !== mr.authorUsername && isCollaborator(commit.author, reader)),
    (commit) => commit.author,
    (commit) => commit.numberOfCommits,
  );
};

const mergedTime = ({ mergedAt }: CommittedMergeRequest): number => (mergedAt ? Date.parse(mergedAt) : 0);

export const mergedMonth = ({ mergedAt }: Pick<CommittedMergeRequest, 'mergedAt'>): string | undefined => {
  if (!mergedAt) return undefined;
  const at = new Date(mergedAt);

  return `${MONTH_ABBREVIATIONS[at.getUTCMonth()]} ${at.getUTCFullYear()}`;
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
  ).map(({ username, count, items }) => {
    const mergeRequests = [...items].sort((a, b) => mergedTime(b) - mergedTime(a));

    return {
      username,
      commitCount: count,
      mergeRequests,
      merged: mergeRequests.filter(({ mergedAt }) => mergedAt).length,
      lastMerged: mergeRequests[0] && mergedMonth(mergeRequests[0]),
    };
  });
