import type { z } from 'zod';
import type { epicsSchema } from '../node/epics/epics_etl';
import type { issuesSchema } from '../node/issues/issue_etl';
import type { mergeRequestsSchema } from '../node/merge_request/merge_request_etl';
import { activeDayCount, daysInYear } from './activityDays';
import { mean, mergeRequestDurationsInHours } from './mergeRequestDurations';
import { itemised, population } from './population';

/**
 * What the story reads its figures from: the four record families, and the reader, who is the one
 * username a figure is counted against rather than counted as a collaborator. Whole buckets,
 * because between them the figures below reach most of what a record carries.
 */
export interface StorySources {
  authoredMergeRequests: z.infer<typeof mergeRequestsSchema>;
  reviewedMergeRequests: z.infer<typeof mergeRequestsSchema>;
  issues: z.infer<typeof issuesSchema>;
  epics?: z.infer<typeof epicsSchema>;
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
const BOT_USERNAME = 'gitlab-bot';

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
  // Neither the reader nor the bot is someone the reader collaborated with.
  collaborators.delete(username);
  collaborators.delete(BOT_USERNAME);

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
    uniqueCollaborators: collaborators.size,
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
