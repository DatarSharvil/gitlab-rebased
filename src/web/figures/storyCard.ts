import type { Capability, RunCapabilities } from '~/shared/capabilities';
import { type StorySources, storyFigures } from '../index/storyFigures';
import {
  type EpicBuckets,
  type IssueBuckets,
  itemised,
  type MergeRequestBuckets,
  population,
  withheld,
} from '../projections/population';
import { streakFigures } from './activity';
import { median, recomputedDurationsInHours } from './mergeRequestDurations';

interface Comments {
  commentCounts: { author: string; numberOfComments: number }[];
}

interface AuthoredAggregates {
  createdAt: string;
  mergedAt?: string | null;
  projectId: string;
  totalLinesAdded: number;
  totalLinesDeleted: number;
  pipelineCount: number;
  failedJobCount: number;
  pipelineDuration: number;
}

export interface StoryCardSources {
  authoredMergeRequests: MergeRequestBuckets<
    AuthoredAggregates & {
      title: string;
      projectName: string;
      reviewerUsernames: string[];
      commitCounts: { author: string }[];
      fileTypeCounts: { extension: string; count: number }[];
    },
    AuthoredAggregates
  >;
  reviewedMergeRequests: StorySources['reviewedMergeRequests'];
  issues: IssueBuckets<
    { createdAt: string; closedAt: string | null } & Comments,
    { createdAt: string; closedAt: string | null }
  >;
  epics: EpicBuckets<
    { createdAt: string; closedAt: string | null } & Comments,
    { createdAt: string; closedAt: string | null }
  >;
  username: string;
  joinedAt: string;
  capabilities: RunCapabilities;
}

export const WITHHELD = 'withheld';

export const CARD_GROUPS = ['Volume', 'Code', 'Speed', 'Reviews', 'Rhythm', 'Reach', 'CI'] as const;

export interface AboutFigure {
  group: (typeof CARD_GROUPS)[number];
  neededForCard: boolean;
  approximate?: true;
  privateLeftOut?: number;
  without?: Capability;
  reads: readonly string[];
}

const AUTHORED = 'authored_merge_requests.mergeRequests';
const REVIEWED = 'reviewed_merge_requests.mergeRequests';
const OPENED = [`${AUTHORED}.createdAt`];
const MERGED = [`${AUTHORED}.mergedAt`];
const MOMENTS = [...OPENED, ...MERGED];
const LINES = [`${AUTHORED}.totalLinesAdded`, `${AUTHORED}.totalLinesDeleted`];
const USERNAME = 'user_info.user_info.username';

const READS = {
  mrs: OPENED,
  monthsMR: MERGED,
  firstMrDate: OPENED,
  busiestMonth: MERGED,
  busiestMonthMrs: MERGED,
  linesAdded: [`${AUTHORED}.totalLinesAdded`],
  linesDeleted: [`${AUTHORED}.totalLinesDeleted`],
  maxChange: LINES,
  docsShare: [`${AUTHORED}.fileTypeCounts`, ...LINES],
  medianMergeHours: MOMENTS,
  longestOpen: [...MOMENTS, `${AUTHORED}.title`],
  reviewsGiven: [`${REVIEWED}.createdAt`],
  reviewsReceived: [`${AUTHORED}.reviewerUsernames`, USERNAME],
  commentsOnOthersWork: [
    `${REVIEWED}.commentCounts`,
    'issues.issues.commentCounts',
    'epics.epics.commentCounts',
    USERNAME,
  ],
  activeDays: [
    ...MOMENTS,
    `${REVIEWED}.createdAt`,
    'issues.issues.createdAt',
    'issues.issues.closedAt',
    'epics.epics.createdAt',
    'epics.epics.closedAt',
  ],
  longestStreak: [
    ...MOMENTS,
    `${REVIEWED}.createdAt`,
    'issues.issues.createdAt',
    'issues.issues.closedAt',
    'epics.epics.createdAt',
    'epics.epics.closedAt',
  ],
  nightShare: MOMENTS,
  weekdayCounts: MOMENTS,
  hourCounts: MOMENTS,
  projects: [`${AUTHORED}.projectId`, `${REVIEWED}.projectId`],
  topProject: [`${AUTHORED}.projectName`],
  issues: ['issues.issues.createdAt'],
  epics: ['epics.epics.createdAt'],
  collaborators: [`${AUTHORED}.reviewerUsernames`, `${AUTHORED}.commitCounts`, `${REVIEWED}.authorUsername`, USERNAME],
  joinedAt: ['user_info.user_info.joinedAt'],
  ciPipelines: [`${AUTHORED}.pipelineCount`],
  ciFailedJobs: [`${AUTHORED}.failedJobCount`],
  ciDurationSeconds: [`${AUTHORED}.pipelineDuration`],
} satisfies Record<string, readonly string[]>;

const DAY_MS = 86_400_000;
const NIGHT_FROM = 22;
const NIGHT_UNTIL = 6;
const SMALL_DIFF = 20;
const MARKDOWN = '.md';

const rounded = (value: number, places: number): number => Math.round(value * 10 ** places) / 10 ** places;

const shareOf = (part: number, whole: number): number | null => (whole === 0 ? null : rounded(part / whole, 3));

const sum = (numbers: number[]): number => numbers.reduce((total, number) => total + number, 0);

const ownComments = (records: Comments[], username: string): number =>
  sum(
    records
      .flatMap(({ commentCounts }) => commentCounts.filter(({ author }) => author === username))
      .map((comment) => comment.numberOfComments),
  );

const isDocs = (mr: {
  totalLinesAdded: number;
  totalLinesDeleted: number;
  fileTypeCounts: { extension: string; count: number }[];
}): boolean => {
  const files = sum(mr.fileTypeCounts.map(({ count }) => count));
  const markdown = sum(mr.fileTypeCounts.filter(({ extension }) => extension === MARKDOWN).map(({ count }) => count));

  return markdown / Math.max(files, 1) > 0.5 || mr.totalLinesAdded + mr.totalLinesDeleted < SMALL_DIFF;
};

const daysOpen = (mr: { createdAt: string; mergedAt?: string | null }): number | null =>
  mr.mergedAt ? (Date.parse(mr.mergedAt) - Date.parse(mr.createdAt)) / DAY_MS : null;

const longestOf = <Record extends { createdAt: string; mergedAt?: string | null }>(records: Record[]) =>
  records.reduce<{ days: number; record: Record } | null>((longest, record) => {
    const days = daysOpen(record);
    return days !== null && (longest === null || days > longest.days) ? { days, record } : longest;
  }, null);

export const storyCardFigures = (sources: StoryCardSources, year: string) => {
  const { authoredMergeRequests, reviewedMergeRequests, issues, epics, username, capabilities } = sources;
  const story = storyFigures(sources, year);
  const streak = streakFigures(sources, year, new Date());

  const authored = population(authoredMergeRequests);
  const publicAuthored = itemised(authoredMergeRequests);
  const privateAuthored = withheld(authoredMergeRequests);
  const prefix = `${year}-`;

  const monthsMR = Array.from({ length: 12 }, () => 0);
  for (const { mergedAt } of authored) {
    if (mergedAt?.startsWith(prefix)) monthsMR[Number(mergedAt.slice(5, 7)) - 1]++;
  }
  const busiest = Math.max(...monthsMR);
  const busiestIndex = monthsMR.indexOf(busiest);

  const moments = authored.flatMap((mr) => (mr.mergedAt ? [mr.createdAt, mr.mergedAt] : [mr.createdAt]));
  const hourCounts = Array.from({ length: 24 }, () => 0);
  const weekdayCounts = Array.from({ length: 7 }, () => 0);
  for (const at of moments) {
    const moment = new Date(at);
    hourCounts[moment.getUTCHours()]++;
    weekdayCounts[moment.getUTCDay()]++;
  }
  const night = sum(hourCounts.filter((_, hour) => hour >= NIGHT_FROM || hour < NIGHT_UNTIL));

  const longest = longestOf(authored);
  const longestPublic = longest && publicAuthored.find((mr) => mr === longest.record);
  const durations = recomputedDurationsInHours(authoredMergeRequests);
  const diffs = capabilities.diffStats;

  const figures = {
    mrs: story.totalAuthoredMRs,
    monthsMR,
    firstMrDate: authored.map((mr) => mr.createdAt.slice(0, 10)).sort()[0] ?? null,
    busiestMonth: busiest > 0 ? `${year}-${String(busiestIndex + 1).padStart(2, '0')}` : null,
    busiestMonthMrs: busiest,
    linesAdded: diffs ? story.totalLinesAdded : WITHHELD,
    linesDeleted: diffs ? story.totalLinesDeleted : WITHHELD,
    maxChange: diffs ? Math.max(0, ...authored.map((mr) => mr.totalLinesAdded + mr.totalLinesDeleted)) : WITHHELD,
    medianMergeHours: durations.length > 0 ? rounded(median(durations), 1) : null,
    longestOpen: longest && {
      days: rounded(longest.days, 1),
      title: longestPublic?.title ?? null,
    },
    reviewsGiven: story.totalReviewedMRs,
    reviewsReceived: sum(publicAuthored.map((mr) => mr.reviewerUsernames.filter((name) => name !== username).length)),
    activeDays: story.activeDays,
    longestStreak: { len: streak.longest.days, start: streak.longest.from || null, end: streak.longest.to || null },
    projects: story.uniqueProjects,
    topProject: {
      name: story.mostActiveProject[1] > 0 ? story.mostActiveProject[0] : null,
      mrs: story.mostActiveProject[1],
    },
    issues: story.totalIssues,
    epics: capabilities.epics ? story.totalEpics : WITHHELD,
    collaborators: story.uniqueCollaborators,
    joinedAt: sources.joinedAt,
    commentsOnOthersWork:
      ownComments(itemised(reviewedMergeRequests), username) +
      ownComments(itemised(issues), username) +
      ownComments(itemised(epics), username),
    nightShare: shareOf(night, moments.length),
    docsShare: diffs ? shareOf(publicAuthored.filter(isDocs).length, publicAuthored.length) : WITHHELD,
    ciPipelines: sum(authored.map((mr) => mr.pipelineCount)),
    ciFailedJobs: sum(authored.map((mr) => mr.failedJobCount)),
    ciDurationSeconds: sum(authored.map((mr) => mr.pipelineDuration)),
    weekdayCounts,
    hourCounts,
  } satisfies Record<string, unknown>;

  const card = (group: AboutFigure['group'], more: Partial<AboutFigure> = {}): Omit<AboutFigure, 'reads'> => ({
    group,
    neededForCard: true,
    ...more,
  });
  const publicOnly = (privateLeftOut: number) => ({ privateLeftOut });
  const withEpics = capabilities.epics ? {} : { without: 'epics' as const };

  const described: Record<keyof typeof figures, Omit<AboutFigure, 'reads'>> = {
    mrs: card('Volume'),
    monthsMR: card('Volume'),
    firstMrDate: card('Volume'),
    busiestMonth: card('Volume'),
    busiestMonthMrs: card('Volume'),
    linesAdded: card('Code'),
    linesDeleted: card('Code'),
    maxChange: card('Code'),
    docsShare: card('Code', { approximate: true, ...publicOnly(privateAuthored) }),
    medianMergeHours: card('Speed'),
    longestOpen: card('Speed', publicOnly(privateAuthored)),
    reviewsGiven: card('Reviews'),
    reviewsReceived: card('Reviews', publicOnly(privateAuthored)),
    commentsOnOthersWork: card('Reviews', {
      ...publicOnly(withheld(reviewedMergeRequests) + withheld(issues) + withheld(epics)),
      ...withEpics,
    }),
    activeDays: card('Rhythm', withEpics),
    longestStreak: card('Rhythm', withEpics),
    nightShare: card('Rhythm', { approximate: true }),
    weekdayCounts: card('Rhythm', { neededForCard: false }),
    hourCounts: card('Rhythm', { neededForCard: false }),
    projects: card('Reach'),
    topProject: card('Reach', publicOnly(privateAuthored)),
    issues: card('Reach'),
    epics: card('Reach'),
    collaborators: card('Reach', publicOnly(privateAuthored + withheld(reviewedMergeRequests))),
    joinedAt: card('Reach'),
    ciPipelines: card('CI', { neededForCard: false }),
    ciFailedJobs: card('CI', { neededForCard: false }),
    ciDurationSeconds: card('CI', { neededForCard: false }),
  };

  const reads: Record<keyof typeof figures, readonly string[]> = READS;
  const about = Object.fromEntries(
    Object.entries(described).map(([key, figure]) => [key, { ...figure, reads: reads[key as keyof typeof figures] }]),
  ) as Record<keyof typeof figures, AboutFigure>;

  return { figures, about };
};
