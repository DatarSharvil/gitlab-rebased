import { percentageOf } from '../figures/percentage';
import { monthNameOf, monthsInOrder } from './months';

type Counted = {
  projectId: string;
  mergedAt?: string | null;
  mergeDurationSeconds: number | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
  commitCount: number;
};

export type PublicStatsMergeRequest = Counted & {
  private: false;
  // Public arm alone: a private record's milestone is one redacted placeholder, worth filtering on nowhere.
  milestone?: string | null;
  projectName: string;
  title: string;
  webUrl: string;
  authorUsername: string;
};
export type PrivateStatsMergeRequest = Counted & { private: true };
export type StatsMergeRequest = PublicStatsMergeRequest | PrivateStatsMergeRequest;

export type FilterType = 'month' | 'milestone';

// A private record's merge date is an aggregate, so it puts a month in the list.
export const filterOptions = (mergeRequests: StatsMergeRequest[], filterType: FilterType): string[] => {
  if (filterType === 'milestone') {
    return [...new Set(mergeRequests.flatMap((mr) => (!mr.private && mr.milestone ? [mr.milestone] : [])))];
  }

  return monthsInOrder(mergeRequests.flatMap((mr) => (mr.mergedAt ? [mr.mergedAt] : [])));
};

export const matchingFilter = <MergeRequest extends StatsMergeRequest>(
  mergeRequests: MergeRequest[],
  filterType: FilterType,
  selected: string,
): MergeRequest[] => {
  if (!selected) {
    return mergeRequests;
  }

  return mergeRequests.filter((mr) => {
    if (filterType === 'milestone') {
      return !mr.private && mr.milestone === selected;
    }
    return Boolean(mr.mergedAt) && monthNameOf(mr.mergedAt as string) === selected;
  });
};

export const mergeRequestTotals = (mergeRequests: StatsMergeRequest[]) => {
  const totalAdditions = mergeRequests.reduce((total, mr) => total + mr.totalLinesAdded, 0);
  const totalDeletions = mergeRequests.reduce((total, mr) => total + mr.totalLinesDeleted, 0);
  const linesChanged = totalAdditions + totalDeletions;

  return {
    totalReviews: mergeRequests.length,
    totalAdditions,
    totalDeletions,
    totalCommits: mergeRequests.reduce((total, mr) => total + mr.commitCount, 0),
    projectCount: new Set(mergeRequests.map((mr) => mr.projectId)).size,
    // Taken here rather than in the markup, so a selection with no lines still has a width to render.
    additionShare: percentageOf(totalAdditions, linesChanged),
    deletionShare: percentageOf(totalDeletions, linesChanged),
  };
};

export const byProject = (mergeRequests: StatsMergeRequest[]): Map<string, PublicStatsMergeRequest[]> => {
  const projects = new Map<string, PublicStatsMergeRequest[]>();

  for (const mr of mergeRequests) {
    if (mr.private) {
      continue;
    }
    const existing = projects.get(mr.projectId);
    if (existing) {
      existing.push(mr);
    } else {
      projects.set(mr.projectId, [mr]);
    }
  }

  return new Map([...projects.entries()].sort(([, a], [, b]) => b.length - a.length));
};

// Aggregates and no name: the private half is summarised rather than listed.
export const privateSummary = (mergeRequests: StatsMergeRequest[]) => {
  const redacted = mergeRequests.filter((mr) => mr.private);

  return {
    count: redacted.length,
    projectCount: new Set(redacted.map((mr) => mr.projectId)).size,
    linesChanged: redacted.reduce((total, mr) => total + mr.totalLinesAdded + mr.totalLinesDeleted, 0),
    commits: redacted.reduce((total, mr) => total + mr.commitCount, 0),
  };
};
