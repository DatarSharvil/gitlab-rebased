import { type EpicBuckets, type IssueBuckets, type MergeRequestBuckets, population } from './population';

/**
 * The timestamps activity is weighed by, and no other field. Stated as what this reads rather than
 * as the published schemas, so a whole bucket satisfies it and a projection down to these fields
 * satisfies it too — which is what lets a page hand an island the fields it reads and no more.
 */
export interface ActivitySources {
  authoredMergeRequests: MergeRequestBuckets<{ createdAt: string; mergedAt?: string | null }>;
  reviewedMergeRequests: MergeRequestBuckets<{ createdAt: string }>;
  issues: IssueBuckets<{ createdAt: string; closedAt: string | null }>;
  epics?: EpicBuckets<{ createdAt: string; closedAt: string | null }>;
}

const WEIGHT = {
  authoredOpened: 2,
  authoredMerged: 3,
  reviewedOpened: 1,
  issueOpened: 1,
  issueClosed: 2,
  epicOpened: 2,
  epicClosed: 3,
} as const;

export const activityDays = (sources: ActivitySources, year: string | number): Map<string, number> => {
  const prefix = `${Number(year)}-`;
  const days = new Map<string, number>();

  const add = (timestamp: string | null | undefined, weight: number): void => {
    if (!timestamp) {
      return;
    }
    const day = timestamp.split('T')[0];
    if (!day.startsWith(prefix)) {
      return;
    }
    days.set(day, (days.get(day) ?? 0) + weight);
  };

  const { authoredMergeRequests, reviewedMergeRequests, issues, epics } = sources;

  for (const mr of population(authoredMergeRequests)) {
    add(mr.createdAt, WEIGHT.authoredOpened);
    add(mr.mergedAt, WEIGHT.authoredMerged);
  }

  for (const mr of population(reviewedMergeRequests)) {
    add(mr.createdAt, WEIGHT.reviewedOpened);
  }

  for (const issue of population(issues)) {
    add(issue.createdAt, WEIGHT.issueOpened);
    add(issue.closedAt, WEIGHT.issueClosed);
  }

  for (const epic of population(epics)) {
    add(epic.createdAt, WEIGHT.epicOpened);
    add(epic.closedAt, WEIGHT.epicClosed);
  }

  return days;
};

export const activeDayCount = (sources: ActivitySources, year: string | number): number =>
  activityDays(sources, year).size;

export const daysInYear = (year: string | number): number => {
  const y = Number(year);
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
};
