import { activeDayCount, daysInYear } from '../figures/activity';
import { mean, mergeRequestDurationsInHours } from '../figures/mergeRequestDurations';
import { isCollaborator } from '../figures/people';
import {
  type EpicBuckets,
  type IssueBuckets,
  itemised,
  type MergeRequestBuckets,
  population,
} from '../projections/population';

/** What a figure counts an authored merge request over: aggregates, so a private one carries them. */
interface AuthoredAggregates {
  createdAt: string;
  mergedAt?: string | null;
  projectId: string;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

/** Less is counted over a reviewed one: no lines of its own, and no figure reads the date it merged. */
interface ReviewedAggregates {
  createdAt: string;
  projectId: string;
}

/**
 * What the story reads its figures from: the fields below, and the reader, who is the one username
 * a figure is counted against rather than counted as a collaborator. Stated as what the figures
 * read rather than as the published schemas, so a whole bucket satisfies it and a bucket projected
 * down to exactly these fields satisfies it too.
 *
 * `storySources` projects to this list, and the compiler holds most of the two together: a figure
 * reaching for a field absent here does not compile, and nor does a projection that dropped a
 * required one. An optional field is the gap — a projection without `mergedAt` satisfies
 * `mergedAt?` — which is why `storySources.test.ts` pins the field lists exactly.
 */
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
  // Required, where the reading `ActivitySources` declares leaves it optional: a run that reached no
  // epic writes the family with both buckets empty rather than leaving it out, and an omitted one
  // would count zero epics without the capability notice that says why.
  epics: EpicBuckets<{ createdAt: string; closedAt: string | null }>;
  username: string;
}

/** Every number and label the story slides show, computed once from the record families. */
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
  /** How many merge requests the average is over, which the slide quotes beside it. */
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

/**
 * The figures the story presents, each over the widest population its own fields allow. A count, a
 * line total, a date and a duration are aggregates, so they read `population` and private work
 * counts towards the year. A language, a project name and a collaborator are content, so they read
 * `itemised` and the figure is over public work alone. So is the reader's comment count: a private
 * merge request carries how many comments it drew, but not who left them.
 */
export const storyFigures = (sources: StorySources, year: string | number): StoryFigures => {
  const { authoredMergeRequests, reviewedMergeRequests, issues, epics, username } = sources;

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
  const cycleTimes = mergeRequestDurationsInHours(authoredMergeRequests);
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
