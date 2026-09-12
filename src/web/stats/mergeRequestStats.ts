import { percentageOf } from '../figures/percentage';
import { monthNameOf, monthsInOrder } from './months';

/** The merge request panel's figures. */

/** What every figure here is folded off, whichever bucket the record came from. */
type Counted = {
  projectId: string;
  mergedAt?: string | null;
  mergeDurationSeconds: number | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
  commitCount: number;
};

// The milestone is on the public arm alone: a private record's is one redacted placeholder, so the
// filter offers none of them and matches none of them, and nothing else here reads it.
export type PublicStatsMergeRequest = Counted & {
  private: false;
  milestone?: string | null;
  projectName: string;
  title: string;
  webUrl: string;
  authorUsername: string;
};
export type PrivateStatsMergeRequest = Counted & { private: true };
export type StatsMergeRequest = PublicStatsMergeRequest | PrivateStatsMergeRequest;

/** Which of the two lists the reader is filtering by. */
export type FilterType = 'month' | 'milestone';

/**
 * The options the filter offers. A private record's merge date is an aggregate, so it puts a month
 * in the list; its milestone is one redacted placeholder, so it offers no milestone to filter on.
 */
export const filterOptions = (mergeRequests: StatsMergeRequest[], filterType: FilterType): string[] => {
  if (filterType === 'milestone') {
    return [...new Set(mergeRequests.flatMap((mr) => (!mr.private && mr.milestone ? [mr.milestone] : [])))];
  }

  return monthsInOrder(mergeRequests.flatMap((mr) => (mr.mergedAt ? [mr.mergedAt] : [])));
};

/** The records the reader's filter leaves, or all of them when nothing is selected. */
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

/**
 * The figures across the top of the panel and the two bars below them, over whichever records the
 * filter left. The shares are what each bar is drawn at, taken here rather than in the markup so
 * that a selection with no lines in it has a width to render.
 */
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
    additionShare: percentageOf(totalAdditions, linesChanged),
    deletionShare: percentageOf(totalDeletions, linesChanged),
  };
};

/** The public records grouped under the project they belong to, busiest project first. */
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

/** What the panel says about the private half instead of listing it: four aggregates and no name. */
export const privateSummary = (mergeRequests: StatsMergeRequest[]) => {
  const redacted = mergeRequests.filter((mr) => mr.private);

  return {
    count: redacted.length,
    projectCount: new Set(redacted.map((mr) => mr.projectId)).size,
    linesChanged: redacted.reduce((total, mr) => total + mr.totalLinesAdded + mr.totalLinesDeleted, 0),
    commits: redacted.reduce((total, mr) => total + mr.commitCount, 0),
  };
};
