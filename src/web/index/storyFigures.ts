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
import { commentsOn, discussed, openFor, pick } from '../figures/rankers';
import { sumBy } from '../figures/sums';
import {
  type AwardBuckets,
  type EpicBuckets,
  type IssueBuckets,
  itemised,
  type MergeRequestBuckets,
  marked,
  population,
} from '../projections/population';
import type { StoryYear } from './storyYear';

interface AuthoredAggregates {
  createdAt: string;
  mergedAt?: string | null;
  projectId: string;
  totalLinesAdded: number;
  totalLinesDeleted: number;
  pipelineCount: number | null;
  failedJobCount: number | null;
}

interface ReviewedAggregates {
  createdAt: string;
}

interface Opened {
  createdAt: string;
  closedAt: string | null;
}

interface Issue extends Opened {
  state: string;
  commentCount: number;
}

type Exchanged<Family extends keyof ExchangeSources> = ExchangeSources[Family][number];

export interface StorySources {
  authoredMergeRequests: MergeRequestBuckets<
    AuthoredAggregates &
      Exchanged<'publicAuthoredMergeRequests'> & {
        projectName: string;
        title: string;
        commitCounts: { author: string }[];
        webUrl: string;
        projectFullPath: string;
      },
    AuthoredAggregates
  >;
  reviewedMergeRequests: MergeRequestBuckets<
    ReviewedAggregates & Exchanged<'publicReviewedMergeRequests'>,
    ReviewedAggregates
  >;
  issues: IssueBuckets<Issue & Exchanged<'publicIssueRecords'> & { title: string; webUrl: string }, Issue>;
  epics: EpicBuckets<Opened & Exchanged<'publicEpicRecords'>, Opened>;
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
  firstMergedUrl: string | null;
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
  contributorLevelMonth: number | null;
  contributorLevelHeld: number | null;
  contributorLevelHeldSince: number | null;
  longestRoad: { title: string | null; url: string | null; days: number } | null;
  pipelineMarathon: { title: string | null; url: string | null; pipelines: number; failedJobs: number } | null;
  mostDiscussed: { title: string; url: string; comments: number; others: number } | null;
  stillOpen: { title: string | null; url: string | null; comments: number } | null;
}

interface ProjectMerges {
  name: string | null;
  merged: number;
  path: string | null;
}

const byMergesThenName = (a: ProjectMerges, b: ProjectMerges): number =>
  b.merged - a.merged ||
  (a.name === null ? 1 : 0) - (b.name === null ? 1 : 0) ||
  (a.name ?? '').localeCompare(b.name ?? '');

const DAY_MS = 86_400_000;

const DAY_SECONDS = 86_400;

const LONGEST_ROAD_DAYS = 30;

const MARATHON_PIPELINES = 10;

const DISCUSSED_COMMENTS = 10;

const DISCUSSED_PEOPLE = 2;

const STILL_OPEN_COMMENTS = 10;

const atLeast =
  <Record>(measure: (record: Record) => number | null, floor: number) =>
  (record: Record): number | null => {
    const value = measure(record);
    return value !== null && value >= floor ? value : null;
  };

const titleOf = (record: { private: true } | { private: false; title: string }): string | null =>
  record.private ? null : record.title;

const urlOf = (record: { private: true } | { private: false; webUrl: string }): string | null =>
  record.private ? null : record.webUrl || null;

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
  const projects = new Map(
    publicAuthored.map((mr) => [mr.projectId, { name: mr.projectName || null, path: mr.projectFullPath || null }]),
  );
  const streak = streakFigures(sources, year, asOf);
  const monthly = monthlyFigures({ ...sources, authoredMergeRequests: merged }, year);
  const days = activityDays(sources, year);
  const [first, ...afterFirst] = marked(merged).sort((a, b) => (a.mergedAt ?? '').localeCompare(b.mergedAt ?? ''));
  const latestFirst = afterFirst.reverse();
  const road = pick(latestFirst, atLeast(openFor, LONGEST_ROAD_DAYS * DAY_SECONDS));
  const marathon = pick(
    latestFirst.filter((mr) => mr !== road?.record),
    atLeast((mr) => mr.pipelineCount, MARATHON_PIPELINES),
  );
  const othersOn = (mr: (typeof latestFirst)[number]) =>
    mr.private ? 0 : mr.commentCounts.filter(({ author }) => isCollaborator(author, username)).length;
  const mostDiscussed = pick(
    latestFirst.filter((mr) => mr !== road?.record && mr !== marathon?.record && othersOn(mr) >= DISCUSSED_PEOPLE),
    atLeast(discussed, DISCUSSED_COMMENTS),
  );
  const stillOpen = pick(
    marked(issues)
      .filter((issue) => issue.state === 'opened' && ofTheYear(issue))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    atLeast(commentsOn, STILL_OPEN_COMMENTS),
  );
  const awardsThisYear = awards ? awardsOfTheYear(awards, year) : { publicAwards: [], privateAwards: [] };
  const awardedThisYear = awardsThisYear.publicAwards;
  const levelThisYear = contributorLevelHeld(awardedThisYear, year, instanceUrl);
  const levelHeld = contributorLevelHeld(awards?.publicAwards ?? [], year, instanceUrl);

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
    firstMergedTitle: (first && titleOf(first)) || null,
    firstMergedUrl: (first && urlOf(first)) || null,
    contributions: [...days.values()].reduce((sum, count) => sum + count, 0),
    activeDays: days.size,
    dailyContributions: dailyOf(days, year),
    hourly: timeOfDay.hourly,
    projectMerges: [...sumBy(mergedThisYear, (mr) => mr.projectId)]
      .map(([projectId, count]) => {
        const { name, path } = projects.get(projectId) ?? { name: null, path: null };
        return { name, merged: count, path };
      })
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
    contributorLevelAwarded: levelThisYear?.level ?? null,
    contributorLevelMonth: levelThisYear ? new Date(levelThisYear.awardedAt).getUTCMonth() : null,
    contributorLevelHeld: levelHeld?.level ?? null,
    contributorLevelHeldSince: levelHeld ? new Date(levelHeld.awardedAt).getUTCFullYear() : null,
    longestRoad: road
      ? { title: titleOf(road.record), url: urlOf(road.record), days: Math.floor(road.value / DAY_SECONDS) }
      : null,
    pipelineMarathon: marathon
      ? {
          title: titleOf(marathon.record),
          url: urlOf(marathon.record),
          pipelines: marathon.value,
          failedJobs: marathon.record.failedJobCount ?? 0,
        }
      : null,
    mostDiscussed:
      mostDiscussed && !mostDiscussed.record.private
        ? {
            title: mostDiscussed.record.title,
            url: mostDiscussed.record.webUrl,
            comments: mostDiscussed.value,
            others: othersOn(mostDiscussed.record),
          }
        : null,
    stillOpen: stillOpen
      ? { title: titleOf(stillOpen.record), url: urlOf(stillOpen.record), comments: stillOpen.value }
      : null,
  };
  for (const figure of withheld) figures[figure] = null;
  return figures;
};
