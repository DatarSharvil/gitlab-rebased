import type { Capability, RunCapabilities } from '~/shared/capabilities';
import { type StorySources, storyFigures } from '../index/storyFigures';
import { storyYear } from '../index/storyYear';
import { itemised, type MergeRequestBuckets, population, withheld } from '../projections/population';
import { activeDayCount, streakFigures, timeOfDayFigures, weekdayFigures } from './activity';
import { longestOpen } from './mergeRequestDurations';
import { sum, sumBy } from './sums';

interface Comments {
  commentCounts: { author: string; numberOfComments: number }[];
}

interface Pipelines {
  pipelineCount: number | null;
  failedJobCount: number | null;
  pipelineDuration: number | null;
}

type StoryAuthored = StorySources['authoredMergeRequests'];

export interface StoryCardSources {
  authoredMergeRequests: MergeRequestBuckets<
    StoryAuthored['publicMergeRequests'][number] &
      Pipelines & { title: string; fileTypeCounts: { extension: string; count: number }[] },
    StoryAuthored['privateMergeRequests'][number] & Pipelines
  >;
  reviewedMergeRequests: MergeRequestBuckets<
    StorySources['reviewedMergeRequests']['publicMergeRequests'][number] & { projectId: string },
    { createdAt: string; projectId: string }
  >;
  issues: StorySources['issues'];
  epics: StorySources['epics'];
  contributions?: StorySources['contributions'];
  username: string;
  joinedAt: string;
  capabilities: RunCapabilities;
}

export const WITHHELD = 'withheld';

export const CARD_GROUPS = ['Volume', 'Code', 'Speed', 'Reviews', 'Rhythm', 'Reach', 'CI'] as const;

interface AboutFigure {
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
const ACTIVE = [
  ...MOMENTS,
  `${REVIEWED}.createdAt`,
  'issues.issues.createdAt',
  'issues.issues.closedAt',
  'epics.epics.createdAt',
  'epics.epics.closedAt',
  'contributions.contributions.createdAt',
  'contributions.contributions.action',
];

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
  activeDays: ACTIVE,
  longestStreak: ACTIVE,
  nightShare: ACTIVE,
  weekdayCounts: ACTIVE,
  hourCounts: ACTIVE,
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

const NIGHT_FROM = 22;
const NIGHT_UNTIL = 6;
const SMALL_DIFF = 20;
const MARKDOWN = '.md';

const rounded = (value: number, places: number): number => Math.round(value * 10 ** places) / 10 ** places;

const shareOf = (part: number, whole: number): number | null => (whole === 0 ? null : rounded(part / whole, 3));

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

export const storyCardFigures = (sources: StoryCardSources, year: string) => {
  const { authoredMergeRequests, reviewedMergeRequests, issues, epics, username, capabilities } = sources;
  const cut = storyYear(sources, year, capabilities);
  const story = storyFigures(cut);
  const streak = streakFigures(sources, year, cut.asOf);

  const authored = population(authoredMergeRequests);
  const publicAuthored = itemised(authoredMergeRequests);
  const privateAuthored = withheld(authoredMergeRequests);
  const [leadingProject] = [...sumBy(publicAuthored, (mr) => mr.projectName || null)].sort((a, b) => b[1] - a[1]);

  const monthsMR = story.monthlyMerges;
  const busiest = Math.max(...monthsMR);
  const busiestIndex = monthsMR.indexOf(busiest);

  const { hourly: hourCounts } = timeOfDayFigures(sources, year);
  const { cells } = weekdayFigures(sources, year);
  const weekdayCounts = Array.from({ length: 7 }, (_, day) =>
    sum(cells.filter(({ weekday }) => weekday === day).map(({ contributions }) => contributions)),
  );
  const night = sum(hourCounts.filter((_, hour) => hour >= NIGHT_FROM || hour < NIGHT_UNTIL));

  const longest = longestOpen(population(cut.merged));
  const diffs = capabilities.diffStats;

  const figures = {
    mrs: story.totalAuthoredMRs,
    monthsMR,
    firstMrDate: authored.map((mr) => mr.createdAt.slice(0, 10)).sort()[0] ?? null,
    busiestMonth: busiest > 0 ? `${year}-${String(busiestIndex + 1).padStart(2, '0')}` : null,
    busiestMonthMrs: busiest,
    linesAdded: story.totalLinesAdded ?? WITHHELD,
    linesDeleted: story.totalLinesDeleted ?? WITHHELD,
    maxChange: diffs ? Math.max(0, ...authored.map((mr) => mr.totalLinesAdded + mr.totalLinesDeleted)) : WITHHELD,
    medianMergeHours: story.medianMergeHours === null ? null : rounded(story.medianMergeHours, 1),
    longestOpen: longest && {
      days: rounded(longest.days, 1),
      title: publicAuthored.find((mr) => mr === longest.record)?.title ?? null,
    },
    reviewsGiven: story.totalReviewedMRs,
    reviewsReceived: sum(publicAuthored.map((mr) => mr.reviewerUsernames.filter((name) => name !== username).length)),
    activeDays: activeDayCount(sources, year),
    longestStreak: { len: streak.longest.days, start: streak.longest.from || null, end: streak.longest.to || null },
    projects: new Set([...authored, ...population(reviewedMergeRequests)].map((mr) => mr.projectId)).size,
    topProject: { name: leadingProject?.[0] ?? null, mrs: leadingProject?.[1] ?? 0 },
    issues: population(issues).length,
    epics: capabilities.epics ? population(epics).length : WITHHELD,
    collaborators: story.uniqueCollaborators,
    joinedAt: sources.joinedAt,
    commentsOnOthersWork:
      ownComments(itemised(reviewedMergeRequests), username) +
      ownComments(itemised(issues), username) +
      ownComments(itemised(epics), username),
    nightShare: shareOf(night, sum(hourCounts)),
    docsShare: diffs ? shareOf(publicAuthored.filter(isDocs).length, publicAuthored.length) : WITHHELD,
    ciPipelines: sum(authored.map((mr) => mr.pipelineCount ?? 0)),
    ciFailedJobs: sum(authored.map((mr) => mr.failedJobCount ?? 0)),
    ciDurationSeconds: sum(authored.map((mr) => mr.pipelineDuration ?? 0)),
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
  const ci = card('CI', {
    neededForCard: false,
    ...(authored.some((mr) => mr.pipelineCount === null) && { approximate: true as const }),
  });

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
    nightShare: card('Rhythm', { approximate: true, ...withEpics }),
    weekdayCounts: card('Rhythm', { neededForCard: false, ...withEpics }),
    hourCounts: card('Rhythm', { neededForCard: false, ...withEpics }),
    projects: card('Reach'),
    topProject: card('Reach', publicOnly(privateAuthored)),
    issues: card('Reach'),
    epics: card('Reach'),
    collaborators: card('Reach', publicOnly(privateAuthored + withheld(reviewedMergeRequests))),
    joinedAt: card('Reach'),
    ciPipelines: ci,
    ciFailedJobs: ci,
    ciDurationSeconds: ci,
  };

  const reads: Record<keyof typeof figures, readonly string[]> = READS;
  const about = Object.fromEntries(
    Object.entries(described).map(([key, figure]) => [key, { ...figure, reads: reads[key as keyof typeof figures] }]),
  ) as Record<keyof typeof figures, AboutFigure>;

  return { figures, about };
};
