import { activeDayCount, daysInYear } from '../figures/activity';
import { mean, recomputedDurationsInHours } from '../figures/mergeRequestDurations';
import { isCollaborator } from '../figures/people';
import {
  type EpicBuckets,
  type IssueBuckets,
  itemised,
  type MergeRequestBuckets,
  population,
} from '../projections/population';

// A private merge request carries aggregates, so these are the private arm of the family below.
interface AuthoredAggregates {
  createdAt: string;
  // An optional field is the gap the compiler leaves; `storySources.test.ts` pins the field lists exactly.
  mergedAt?: string | null;
  projectId: string;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

// Smaller than the authored set: a reviewed merge request has no lines, and no figure reads its merge date.
interface ReviewedAggregates {
  createdAt: string;
  projectId: string;
}

// A read shape, not the published schemas: a bucket satisfies it, and so does a projection to these fields.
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
  // Required where `ActivitySources` leaves it optional: an omitted family counts zero epics with no notice why.
  epics: EpicBuckets<{ createdAt: string; closedAt: string | null }>;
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

const TOP_LANGUAGES = 6;

const ranked = (counts: Map<string, number>): [string, number][] => [...counts.entries()].sort((a, b) => b[1] - a[1]);

const tally = <T>(records: T[], key: (record: T) => string | null | undefined): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const record of records) {
    const name = key(record);
    if (name) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return counts;
};

const monthName = (month: string): string =>
  new Date(`${month}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

export const storyFigures = (sources: StorySources, year: string | number): StoryFigures => {
  const { authoredMergeRequests, reviewedMergeRequests, issues, epics, username } = sources;

  // Aggregates read `population`, so private work counts; content reads `itemised` and is over public work alone.
  const authored = population(authoredMergeRequests);
  const reviewed = population(reviewedMergeRequests);
  const publicAuthored = itemised(authoredMergeRequests);
  const publicReviewed = itemised(reviewedMergeRequests);

  const collaborators = new Set<string>();
  const languages = new Map<string, number>();
  for (const mr of publicAuthored) {
    for (const reviewer of mr.reviewerUsernames) {
      collaborators.add(reviewer);
    }
    for (const commit of mr.commitCounts) {
      collaborators.add(commit.author);
    }
    for (const fileType of mr.fileTypeCounts) {
      languages.set(fileType.extension, (languages.get(fileType.extension) ?? 0) + fileType.count);
    }
  }
  let totalComments = 0;
  // A private merge request carries how many comments it drew, but not who left them.
  for (const mr of publicReviewed) {
    collaborators.add(mr.authorUsername);
    for (const comment of mr.commentCounts) {
      if (comment.author === username) {
        totalComments += comment.numberOfComments;
      }
    }
  }
  const [busiest] = ranked(tally(authored, (mr) => mr.mergedAt?.substring(0, 7)));
  const [leadingProject] = ranked(tally(publicAuthored, (mr) => mr.projectName));
  const cycleTimes = recomputedDurationsInHours(authoredMergeRequests);
  const activeDays = activeDayCount(sources, year);

  return {
    totalAuthoredMRs: authored.length,
    totalReviewedMRs: reviewed.length,
    totalIssues: population(issues).length,
    totalEpics: population(epics).length,
    totalLinesAdded: authored.reduce((sum, mr) => sum + mr.totalLinesAdded, 0),
    totalLinesDeleted: authored.reduce((sum, mr) => sum + mr.totalLinesDeleted, 0),
    // A project id identifies private work, so it is counted and never returned.
    uniqueProjects: new Set([...authored, ...reviewed].map((mr) => mr.projectId)).size,
    // Asked of `people.ts` rather than answered here, so this is the population the social page shows.
    uniqueCollaborators: [...collaborators].filter((name) => isCollaborator(name, username)).length,
    topLanguages: ranked(languages).slice(0, TOP_LANGUAGES),
    activeDays,
    activeDaysPercent: Math.round((activeDays / daysInYear(year)) * 100),
    busiestMonth: busiest ? { month: monthName(busiest[0]), count: busiest[1] } : { month: 'N/A', count: 0 },
    mostActiveProject: leadingProject ?? ['N/A', 0],
    totalComments,
    averageMRCycleTime: Math.round(mean(cycleTimes)),
    totalMergedMRs: cycleTimes.length,
  };
};
