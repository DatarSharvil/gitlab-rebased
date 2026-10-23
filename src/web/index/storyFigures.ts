import { type ExchangeSources, exchanges } from '../dashboard/people/interactions';
import { type ActivitySources, monthlyFigures, streakFigures } from '../figures/activity';
import { durationsInHours, longestOpen, median } from '../figures/mergeRequestDurations';
import { isCollaborator } from '../figures/people';
import { sumBy } from '../figures/sums';
import {
  type EpicBuckets,
  type IssueBuckets,
  itemised,
  type MergeRequestBuckets,
  population,
} from '../projections/population';
import type { StoryYear } from './storyYear';

interface AuthoredAggregates {
  createdAt: string;
  mergedAt?: string | null;
  projectId: string;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

interface ReviewedAggregates {
  createdAt: string;
  mergedAt?: string | null;
  approvedAt?: string | null;
}

interface Moments {
  createdAt: string;
  closedAt: string | null;
}

type Exchanged<Family extends keyof ExchangeSources> = ExchangeSources[Family][number];

export interface StorySources {
  authoredMergeRequests: MergeRequestBuckets<
    AuthoredAggregates &
      Exchanged<'publicAuthoredMergeRequests'> & {
        projectName: string;
        commitCounts: { author: string }[];
      },
    AuthoredAggregates
  >;
  reviewedMergeRequests: MergeRequestBuckets<
    ReviewedAggregates & Exchanged<'publicReviewedMergeRequests'>,
    ReviewedAggregates
  >;
  issues: IssueBuckets<Moments & Exchanged<'publicIssueRecords'>, Moments>;
  epics: EpicBuckets<Moments & Exchanged<'publicEpicRecords'>, Moments>;
  contributions?: ActivitySources['contributions'];
  username: string;
  joinedAt?: string;
}

export interface StoryFigures {
  totalAuthoredMRs: number;
  totalReviewedMRs: number;
  movedSomeoneForward: number | null;
  totalLinesAdded: number | null;
  totalLinesDeleted: number | null;
  uniqueCollaborators: number;
  totalMergedMRs: number;
  firstMergedOn: string | null;
  projectMerges: ProjectMerges[];
  fastestMergeHours: number | null;
  medianMergeHours: number | null;
  medianOpenDays: number | null;
  medianStreakDays: number | null;
  monthlyMerges: number[];
  monthlyReviews: number[];
  mergesPerWeek: number | null;
  longestStreak: { days: number; from: string; to: string } | null;
  longestOpen: { days: number } | null;
  topCollaborators: { username: string; exchanges: number }[];
  joinedAt: string | null;
}

export interface ProjectMerges {
  name: string | null;
  merged: number;
}

const byMergesThenName = (a: ProjectMerges, b: ProjectMerges): number =>
  b.merged - a.merged ||
  (a.name === null ? 1 : 0) - (b.name === null ? 1 : 0) ||
  (a.name ?? '').localeCompare(b.name ?? '');

const HOURS_PER_DAY = 24;

const DAY_MS = 86_400_000;

const movedSomeoneForward = (reviewed: ReviewedAggregates[]): number | null => {
  if (reviewed.some((mr) => mr.approvedAt === undefined)) return null;
  return reviewed.filter(({ approvedAt, mergedAt }) => {
    const waited = Date.parse(mergedAt ?? '') - Date.parse(approvedAt ?? '');
    return waited >= 0 && waited <= DAY_MS;
  }).length;
};

const TOP_COLLABORATORS = 9;

export const storyFigures = ({ sources, year, asOf, merged, weeksSoFar, withheld }: StoryYear): StoryFigures => {
  const { authoredMergeRequests, reviewedMergeRequests, issues, epics, username } = sources;

  const authored = population(authoredMergeRequests);
  const reviewed = population(reviewedMergeRequests);
  const publicAuthored = itemised(authoredMergeRequests);
  const publicReviewed = itemised(reviewedMergeRequests);
  const mergedThisYear = population(merged);

  const collaborators = new Set<string>();
  for (const mr of publicAuthored) {
    for (const reviewer of mr.reviewerUsernames) {
      collaborators.add(reviewer);
    }
    for (const commit of mr.commitCounts) {
      collaborators.add(commit.author);
    }
  }
  for (const mr of publicReviewed) {
    collaborators.add(mr.authorUsername);
  }
  const mergeHoursThisYear = durationsInHours(mergedThisYear);
  const projectNames = new Map(publicAuthored.map((mr) => [mr.projectId, mr.projectName || null]));
  const medianMergeHours = mergeHoursThisYear.length > 0 ? median(mergeHoursThisYear) : null;
  const streak = streakFigures(sources, year, asOf);
  const longest = longestOpen(mergedThisYear);
  const monthly = monthlyFigures({ ...sources, authoredMergeRequests: merged }, year);

  const figures: StoryFigures = {
    totalAuthoredMRs: authored.length,
    totalReviewedMRs: reviewed.length,
    movedSomeoneForward: movedSomeoneForward(reviewed),
    totalLinesAdded: authored.reduce((sum, mr) => sum + mr.totalLinesAdded, 0),
    totalLinesDeleted: authored.reduce((sum, mr) => sum + mr.totalLinesDeleted, 0),
    uniqueCollaborators: [...collaborators].filter((name) => isCollaborator(name, username)).length,
    totalMergedMRs: mergedThisYear.length,
    firstMergedOn:
      mergedThisYear
        .map((mr) => mr.mergedAt ?? '')
        .sort()[0]
        ?.slice(0, 10) ?? null,
    projectMerges: [...sumBy(mergedThisYear, (mr) => mr.projectId)]
      .map(([projectId, count]) => ({ name: projectNames.get(projectId) ?? null, merged: count }))
      .sort(byMergesThenName),
    fastestMergeHours: mergeHoursThisYear[0] ?? null,
    medianMergeHours,
    medianOpenDays: medianMergeHours === null ? null : medianMergeHours / HOURS_PER_DAY,
    medianStreakDays: streak.medianDays,
    monthlyMerges: monthly.mergeRequestsMerged,
    monthlyReviews: monthly.mergeRequestsReviewed,
    mergesPerWeek: mergedThisYear.length > 0 ? mergedThisYear.length / weeksSoFar : null,
    longestStreak: streak.longest.days > 0 ? streak.longest : null,
    longestOpen: longest && { days: Math.round(longest.days * 10) / 10 },
    topCollaborators: exchanges(
      {
        publicAuthoredMergeRequests: publicAuthored,
        publicReviewedMergeRequests: publicReviewed,
        publicIssueRecords: itemised(issues),
        publicEpicRecords: itemised(epics),
      },
      username,
    ).slice(0, TOP_COLLABORATORS),
    joinedAt: sources.joinedAt ?? null,
  };
  for (const figure of withheld) figures[figure] = null;
  return figures;
};
