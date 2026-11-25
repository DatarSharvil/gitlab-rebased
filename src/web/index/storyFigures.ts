import { withinTheYear } from '~/shared/years';
import { type ExchangeSources, exchanges } from '../dashboard/people/interactions';
import {
  type AchievementCount,
  achievementCounts,
  awardsOfTheYear,
  contributorLevelHeld,
  type JourneyAward,
  type JourneyTag,
  journeyTagOf,
} from '../figures/achievements';
import {
  type ActivitySources,
  activityDays,
  monthlyFigures,
  streakFigures,
  timeOfDayFigures,
} from '../figures/activity';
import { durationsInHours, median } from '../figures/mergeRequestDurations';
import { isCollaborator, isDuo } from '../figures/people';
import { sumBy } from '../figures/sums';
import {
  type AwardBuckets,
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
        title: string;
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
  awards?: AwardBuckets<JourneyAward, { createdAt: string }>;
  username: string;
  joinedAt?: string;
  instanceUrl?: string;
}

export interface StoryFigures {
  totalAuthoredMRs: number;
  totalReviewedMRs: number;
  totalLinesAdded: number | null;
  totalLinesDeleted: number | null;
  shrinkingMRs: number | null;
  uniqueCollaborators: number;
  totalMergedMRs: number;
  duoReviewedMRs: number;
  firstMergedOn: string | null;
  firstMergedTitle: string | null;
  contributions: number;
  activeDays: number;
  dailyContributions: number[];
  hourly: number[];
  projectMerges: ProjectMerges[];
  medianMergeHours: number | null;
  monthlyMerges: number[];
  longestStreak: { days: number; from: string; to: string } | null;
  topCollaborators: { username: string; exchanges: number }[];
  issueCount: number;
  commentCount: number | null;
  achievements: AchievementCount[];
  privateAwards: number;
  contributorJourneyTag: JourneyTag | null;
  contributorLevelAwarded: number | null;
  contributorLevelHeld: number | null;
}

interface ProjectMerges {
  name: string | null;
  merged: number;
}

const byMergesThenName = (a: ProjectMerges, b: ProjectMerges): number =>
  b.merged - a.merged ||
  (a.name === null ? 1 : 0) - (b.name === null ? 1 : 0) ||
  (a.name ?? '').localeCompare(b.name ?? '');

const DAY_MS = 86_400_000;

const daysInYear = (year: number) => (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY_MS;

const dailyOf = (days: Map<string, number>, year: number): number[] => {
  const daily = Array.from({ length: daysInYear(year) }, () => 0);
  for (const [day, count] of days) {
    const index = (Date.parse(`${day}T00:00:00Z`) - Date.UTC(year, 0, 1)) / DAY_MS;
    if (index >= 0 && index < daily.length) daily[index] = count;
  }
  return daily;
};

export const storyFigures = ({ sources, year, asOf, merged, withheld }: StoryYear, timeZone = 'UTC'): StoryFigures => {
  const { authoredMergeRequests, reviewedMergeRequests, issues, epics, contributions, awards, username, instanceUrl } =
    sources;
  const ofTheYear = ({ createdAt }: { createdAt: string }) => withinTheYear(createdAt, year);

  const authored = population(authoredMergeRequests);
  const reviewed = population(reviewedMergeRequests);
  const publicAuthored = itemised(authoredMergeRequests);
  const publicReviewed = itemised(reviewedMergeRequests);
  const mergedThisYear = population(merged);
  const publicMerged = itemised(merged);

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
  const streak = streakFigures(sources, year, asOf);
  const monthly = monthlyFigures({ ...sources, authoredMergeRequests: merged }, year);
  const days = activityDays(sources, year);
  const first = [...mergedThisYear].sort((a, b) => (a.mergedAt ?? '').localeCompare(b.mergedAt ?? ''))[0];
  const firstPublic = first && publicMerged.find((mr) => mr === first);
  const awardsThisYear = awards ? awardsOfTheYear(awards, year) : { publicAwards: [], privateAwards: [] };
  const awardedThisYear = awardsThisYear.publicAwards;

  const timeOfDay = timeOfDayFigures(sources, year, timeZone);
  const figures: StoryFigures = {
    totalAuthoredMRs: authored.length,
    totalReviewedMRs: reviewed.length,
    totalLinesAdded: authored.reduce((sum, mr) => sum + mr.totalLinesAdded, 0),
    totalLinesDeleted: authored.reduce((sum, mr) => sum + mr.totalLinesDeleted, 0),
    shrinkingMRs: authored.filter((mr) => mr.totalLinesDeleted > mr.totalLinesAdded).length,
    uniqueCollaborators: [...collaborators].filter((name) => isCollaborator(name, username)).length,
    totalMergedMRs: mergedThisYear.length,
    duoReviewedMRs: publicMerged.filter((mr) => mr.reviewerUsernames.some(isDuo)).length,
    firstMergedOn: first?.mergedAt?.slice(0, 10) ?? null,
    firstMergedTitle: firstPublic?.title || null,
    contributions: [...days.values()].reduce((sum, count) => sum + count, 0),
    activeDays: days.size,
    dailyContributions: dailyOf(days, year),
    hourly: timeOfDay.hourly,
    projectMerges: [...sumBy(mergedThisYear, (mr) => mr.projectId)]
      .map(([projectId, count]) => ({ name: projectNames.get(projectId) ?? null, merged: count }))
      .sort(byMergesThenName),
    medianMergeHours: mergeHoursThisYear.length > 0 ? median(mergeHoursThisYear) : null,
    monthlyMerges: monthly.mergeRequestsMerged,
    longestStreak: streak.longest.days > 0 ? streak.longest : null,
    topCollaborators: exchanges(
      {
        publicAuthoredMergeRequests: publicAuthored,
        publicReviewedMergeRequests: publicReviewed,
        publicIssueRecords: itemised(issues),
        publicEpicRecords: itemised(epics),
      },
      username,
    ),
    issueCount: population(issues).filter(ofTheYear).length,
    commentCount: contributions
      ? population(contributions).filter((event) => event.action === 'commented' && ofTheYear(event)).length
      : null,
    achievements: achievementCounts(awardedThisYear, instanceUrl),
    privateAwards: awardsThisYear.privateAwards.length,
    contributorJourneyTag: journeyTagOf(awardedThisYear, instanceUrl) ?? null,
    contributorLevelAwarded: contributorLevelHeld(awardedThisYear, year, instanceUrl)?.level ?? null,
    contributorLevelHeld: contributorLevelHeld(awards?.publicAwards ?? [], year, instanceUrl)?.level ?? null,
  };
  for (const figure of withheld) figures[figure] = null;
  return figures;
};
