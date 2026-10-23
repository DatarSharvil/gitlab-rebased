import { type InteractionActivity, type InteractionSources, interactions } from '../dashboard/people/interactions';
import { type ActivitySources, activeDayCount, daysInYear, monthlyFigures, streakFigures } from '../figures/activity';
import {
  durationsInHours,
  longestOpen,
  mean,
  median,
  recomputedDurationsInHours,
} from '../figures/mergeRequestDurations';
import { isCollaborator } from '../figures/people';
import { sumBy } from '../figures/sums';
import {
  type EpicBuckets,
  type IssueBuckets,
  itemised,
  type MergeRequestBuckets,
  population,
} from '../projections/population';

interface AuthoredAggregates {
  createdAt: string;
  mergedAt?: string | null;
  projectId: string;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

interface ReviewedAggregates {
  createdAt: string;
  projectId: string;
}

interface Moments {
  createdAt: string;
  closedAt: string | null;
}

type Interacted<Family extends keyof InteractionSources> = InteractionSources[Family][number];

export interface StorySources {
  authoredMergeRequests: MergeRequestBuckets<
    AuthoredAggregates &
      Interacted<'publicAuthoredMergeRequests'> & {
        projectName: string;
        commitCounts: { author: string }[];
        fileTypeCounts: { extension: string; count: number }[];
      },
    AuthoredAggregates
  >;
  reviewedMergeRequests: MergeRequestBuckets<
    ReviewedAggregates & Interacted<'publicReviewedMergeRequests'>,
    ReviewedAggregates
  >;
  issues: IssueBuckets<Moments & Interacted<'publicIssueRecords'>, Moments>;
  epics: EpicBuckets<Moments & Interacted<'publicEpicRecords'>, Moments>;
  contributions?: ActivitySources['contributions'];
  username: string;
  joinedAt?: string;
}

export interface StoryFigures {
  totalAuthoredMRs: number;
  totalReviewedMRs: number;
  totalIssues: number;
  totalEpics: number;
  totalLinesAdded: number;
  totalLinesDeleted: number;
  uniqueProjects: number;
  uniqueCollaborators: number;
  topLanguages: [string, number][];
  activeDays: number;
  busiestMonth: { month: string; count: number };
  mostActiveProject: [string, number];
  totalComments: number;
  averageMRCycleTime: number | null;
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

export const NOT_AVAILABLE = 'N/A';

const TOP_LANGUAGES = 6;

const HOURS_PER_DAY = 24;

const DAYS_PER_WEEK = 7;

const DAY_MS = 86_400_000;

const TOP_COLLABORATORS = 9;

const EXCHANGES: InteractionActivity[] = ['comments', 'reviews_received', 'reviews_given'];

const EVERYONE = { dimension: 'all', path: 'all' } as const;

const daysSoFar = (year: string | number, asOf: Date): number =>
  Math.min(daysInYear(year), Math.floor((asOf.getTime() - Date.UTC(Number(year), 0, 1)) / DAY_MS) + 1);

const ranked = (counts: Map<string, number>): [string, number][] => [...counts.entries()].sort((a, b) => b[1] - a[1]);

const monthName = (month: string): string =>
  new Date(`${month}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

export const storyFigures = (sources: StorySources, year: string | number, asOf = new Date()): StoryFigures => {
  const { authoredMergeRequests, reviewedMergeRequests, issues, epics, username } = sources;

  const authored = population(authoredMergeRequests);
  const reviewed = population(reviewedMergeRequests);
  const publicAuthored = itemised(authoredMergeRequests);
  const publicReviewed = itemised(reviewedMergeRequests);

  const collaborators = new Set<string>();
  for (const mr of publicAuthored) {
    for (const reviewer of mr.reviewerUsernames) {
      collaborators.add(reviewer);
    }
    for (const commit of mr.commitCounts) {
      collaborators.add(commit.author);
    }
  }
  let totalComments = 0;
  for (const mr of publicReviewed) {
    collaborators.add(mr.authorUsername);
    for (const comment of mr.commentCounts) {
      if (comment.author === username) {
        totalComments += comment.numberOfComments;
      }
    }
  }
  const languages = sumBy(
    publicAuthored.flatMap((mr) => mr.fileTypeCounts),
    (fileType) => fileType.extension,
    (fileType) => fileType.count,
  );
  const [busiest] = ranked(sumBy(authored, (mr) => mr.mergedAt?.substring(0, 7) || null));
  const [leadingProject] = ranked(sumBy(publicAuthored, (mr) => mr.projectName || null));
  const cycleTimes = recomputedDurationsInHours(authoredMergeRequests);
  const mergedThisYear = authored.filter(({ mergedAt }) => mergedAt?.startsWith(`${year}-`));
  const mergeHoursThisYear = durationsInHours(mergedThisYear);
  const projectNames = new Map(publicAuthored.map((mr) => [mr.projectId, mr.projectName || null]));
  const medianMergeHours = mergeHoursThisYear.length > 0 ? median(mergeHoursThisYear) : null;
  const streak = streakFigures(sources, year, asOf);
  const longest = longestOpen(mergedThisYear);
  const monthly = monthlyFigures(sources, year);
  const people: InteractionSources = {
    publicAuthoredMergeRequests: publicAuthored,
    publicReviewedMergeRequests: publicReviewed,
    publicIssueRecords: itemised(issues),
    publicEpicRecords: itemised(epics),
  };

  return {
    totalAuthoredMRs: authored.length,
    totalReviewedMRs: reviewed.length,
    totalIssues: population(issues).length,
    totalEpics: population(epics).length,
    totalLinesAdded: authored.reduce((sum, mr) => sum + mr.totalLinesAdded, 0),
    totalLinesDeleted: authored.reduce((sum, mr) => sum + mr.totalLinesDeleted, 0),
    uniqueProjects: new Set([...authored, ...reviewed].map((mr) => mr.projectId)).size,
    uniqueCollaborators: [...collaborators].filter((name) => isCollaborator(name, username)).length,
    topLanguages: ranked(languages).slice(0, TOP_LANGUAGES),
    activeDays: activeDayCount(sources, year),
    busiestMonth: busiest ? { month: monthName(busiest[0]), count: busiest[1] } : { month: NOT_AVAILABLE, count: 0 },
    mostActiveProject: leadingProject ?? [NOT_AVAILABLE, 0],
    totalComments,
    averageMRCycleTime: cycleTimes.length > 0 ? Math.round(mean(cycleTimes)) : null,
    totalMergedMRs: mergedThisYear.length,
    firstMergedOn:
      mergedThisYear
        .map((mr) => mr.mergedAt ?? '')
        .sort()[0]
        ?.slice(0, 10) ?? null,
    projectMerges: [...sumBy(mergedThisYear, (mr) => mr.projectId)]
      .map(([projectId, merged]) => ({ name: projectNames.get(projectId) ?? null, merged }))
      .sort(byMergesThenName),
    fastestMergeHours: mergeHoursThisYear[0] ?? null,
    medianMergeHours,
    medianOpenDays: medianMergeHours === null ? null : medianMergeHours / HOURS_PER_DAY,
    medianStreakDays: streak.medianDays,
    monthlyMerges: monthly.mergeRequestsMerged,
    monthlyReviews: monthly.mergeRequestsReviewed,
    mergesPerWeek: mergedThisYear.length > 0 ? mergedThisYear.length / (daysSoFar(year, asOf) / DAYS_PER_WEEK) : null,
    longestStreak: streak.longest.days > 0 ? streak.longest : null,
    longestOpen: longest && { days: Math.round(longest.days * 10) / 10 },
    topCollaborators: ranked(
      sumBy(
        EXCHANGES.flatMap((activity) => interactions(people, activity, EVERYONE, username)),
        (person) => person.username,
        (person) => person.count,
      ),
    )
      .slice(0, TOP_COLLABORATORS)
      .map(([name, exchanges]) => ({ username: name, exchanges })),
    joinedAt: sources.joinedAt ?? null,
  };
};
