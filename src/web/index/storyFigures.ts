import { type ActivitySources, activeDayCount, daysInYear } from '../figures/activity';
import { mean, recomputedDurationsInHours } from '../figures/mergeRequestDurations';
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

export interface StorySources {
  authoredMergeRequests: MergeRequestBuckets<
    AuthoredAggregates & {
      projectName: string;
      reviewerUsernames: string[];
      commitCounts: { author: string }[];
      fileTypeCounts: { extension: string; count: number }[];
    },
    AuthoredAggregates
  >;
  reviewedMergeRequests: MergeRequestBuckets<
    ReviewedAggregates & { authorUsername: string; commentCounts: { author: string; numberOfComments: number }[] },
    ReviewedAggregates
  >;
  issues: IssueBuckets<{ createdAt: string; closedAt: string | null }>;
  epics: EpicBuckets<{ createdAt: string; closedAt: string | null }>;
  contributions?: ActivitySources['contributions'];
  username: string;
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
  activeDaysPercent: number;
  busiestMonth: { month: string; count: number };
  mostActiveProject: [string, number];
  totalComments: number;
  averageMRCycleTime: number;
  totalMergedMRs: number;
}

export const NOT_AVAILABLE = 'N/A';

const TOP_LANGUAGES = 6;

const ranked = (counts: Map<string, number>): [string, number][] => [...counts.entries()].sort((a, b) => b[1] - a[1]);

const monthName = (month: string): string =>
  new Date(`${month}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

export const storyFigures = (sources: StorySources, year: string | number): StoryFigures => {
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
  const activeDays = activeDayCount(sources, year);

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
    activeDays,
    activeDaysPercent: Math.round((activeDays / daysInYear(year)) * 100),
    busiestMonth: busiest ? { month: monthName(busiest[0]), count: busiest[1] } : { month: NOT_AVAILABLE, count: 0 },
    mostActiveProject: leadingProject ?? [NOT_AVAILABLE, 0],
    totalComments,
    averageMRCycleTime: Math.round(mean(cycleTimes)),
    totalMergedMRs: cycleTimes.length,
  };
};
