import type { ContributionAction } from '~/cli/contributions/contribution_bucketing';
import { type StoryFigures, type StorySources, storyFigures } from './storyFigures';
import type { StoryContext } from './storyLevels';
import { storyYear } from './storyYear';

export const SAMPLE_YEAR = 'Sample year';

interface Merge {
  project: string;
  on: string;
  title: string;
  added: number;
  deleted: number;
  openDays: number;
  pipelines?: number;
  comments?: number;
  duo?: true;
}

interface InventedYear {
  joined: { yearsBefore: number; on: string };
  merges: readonly Merge[];
  reviewsByMonth: readonly number[];
  work: Record<string, Partial<Record<ContributionAction, number>>>;
  workByMonth: readonly number[];
  people: readonly string[];
  awards: readonly { name: string; on: string }[];
}

const merged = (
  project: string,
  on: string,
  title: string,
  [added, deleted]: [number, number],
  openDays: number,
  more: Pick<Merge, 'pipelines' | 'comments' | 'duo'> = {},
): Merge => ({ project, on, title, added, deleted, openDays, ...more });

const DUO = 'gitlabduo';

const PEOPLE = ['ada.sample', 'jun.sample', 'elif.sample', 'oskar.sample', 'priya.sample', 'mateo.sample'];

const INVENTED: InventedYear = {
  joined: { yearsBefore: 3, on: '03-14' },
  merges: [
    merged('lantern-ui', '01-20', 'Add a size option to the button', [46, 12], 2),
    merged('lantern-ui', '02-11', 'Fix the focus ring on dark backgrounds', [18, 9], 1),
    merged('harbor-docs', '03-04', 'Explain how to rotate a token', [120, 4], 3, { duo: true }),
    merged('lantern-ui', '03-25', 'Remove the old dropdown', [15, 340], 6),
    merged('orchard', '04-15', 'Retry a failed sync once', [64, 20], 4, { pipelines: 14 }),
    merged('lantern-ui', '05-27', 'Keyboard shortcuts for the editor', [210, 35], 9, { comments: 6 }),
    merged('orchard', '06-17', 'Say why a sync stopped', [38, 6], 1, { duo: true }),
    merged('harbor-docs', '07-08', 'Fix broken links in the setup guide', [12, 12], 1),
    merged('lantern-ui', '09-02', 'Load the settings page faster', [95, 60], 5),
    merged('lantern-ui', '09-23', 'An empty state for the pipeline list', [72, 8], 2, { duo: true }),
    merged('orchard', '10-14', 'Split the importer into steps', [260, 180], 41),
    merged('lantern-ui', '11-18', 'Dark mode for charts', [130, 22], 3),
  ],
  reviewsByMonth: [2, 2, 3, 2, 2, 1, 2, 2, 3, 2, 2, 1],
  work: {
    'lantern-ui': { pushed: 30, mergeRequestOpened: 7, commented: 24, approved: 9 },
    orchard: { pushed: 18, mergeRequestOpened: 3, commented: 12, approved: 4 },
    'harbor-docs': { pushed: 8, mergeRequestOpened: 2, commented: 6, approved: 2 },
  },
  workByMonth: [8, 9, 12, 10, 9, 7, 6, 5, 12, 11, 10, 6],
  people: PEOPLE,
  awards: [
    { name: 'Docs hero', on: '07-20' },
    { name: 'Fast review!', on: '03-02' },
    { name: 'Fast review!', on: '09-14' },
  ],
};

const repeated = <T>(count: number, value: T): T[] => Array.from({ length: count }, () => value);

const spreadOut = <T>(groups: readonly T[][]): T[] =>
  groups
    .flatMap((group) => group.map((item, index) => ({ item, at: (index + 0.5) / group.length })))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);

const at = (year: number, monthDay: string, hour = 12) => `${year}-${monthDay}T${String(hour).padStart(2, '0')}:00:00Z`;

const monthDay = (month: number, day: number) =>
  `${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const sourcesOf = (invented: InventedYear, year: number): Omit<StorySources, 'username' | 'joinedAt'> => {
  const person = (index: number) => invented.people[index % invented.people.length] as string;
  const work = spreadOut(
    Object.entries(invented.work).flatMap(([project, actions]) =>
      Object.entries(actions).map(([action, count]) =>
        repeated(count, { project, action: action as ContributionAction }),
      ),
    ),
  );
  const weights = invented.workByMonth;
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  const upTo = weights.map((_, month) => weights.slice(0, month + 1).reduce((sum, weight) => sum + weight, 0) / all);
  const contributions = work.map(({ project, action }, index) => {
    const month = upTo.findIndex((share) => share > (index + 0.5) / work.length);
    return {
      createdAt: at(year, monthDay(month, 1 + ((index * 3) % 27)), 9 + (index % 8)),
      action,
      projectId: project,
      projectName: project,
      projectFullPath: '',
    };
  });
  const merges = invented.merges.map((merge, index) => {
    const mergedAt = at(year, merge.on);
    return {
      projectId: merge.project,
      projectName: merge.project,
      projectFullPath: '',
      title: merge.title,
      webUrl: '',
      createdAt: new Date(Date.parse(mergedAt) - merge.openDays * 86_400_000).toISOString(),
      mergedAt,
      totalLinesAdded: merge.added,
      totalLinesDeleted: merge.deleted,
      pipelineCount: merge.pipelines ?? 2,
      failedJobCount: merge.pipelines ? 3 : 0,
      reviewerUsernames: merge.duo ? [person(index), DUO] : [person(index)],
      commitCounts: [],
      commentCounts: [
        { author: person(index + 1), numberOfComments: merge.comments ?? 2 },
        { author: person(index + 2), numberOfComments: merge.comments ?? 1 },
      ],
    };
  });
  const reviewed = invented.reviewsByMonth.flatMap((count, month) =>
    Array.from({ length: count }, (_, index) => ({
      createdAt: at(year, monthDay(month, 4 + index * 7)),
      authorUsername: person(month + index),
      commentCounts: [],
    })),
  );
  return {
    authoredMergeRequests: { publicMergeRequests: merges, privateMergeRequests: [] },
    reviewedMergeRequests: { publicMergeRequests: reviewed, privateMergeRequests: [] },
    issues: { publicIssues: [], privateIssues: [] },
    epics: { publicEpics: [], privateEpics: [] },
    contributions: { publicContributions: contributions, privateContributions: [] },
    awards: {
      publicAwards: invented.awards.map(({ name, on }) => ({
        name,
        groupFullPath: 'sample-group',
        createdAt: at(year, on),
      })),
      privateAwards: [],
    },
  };
};

export interface SampleYear {
  figures: StoryFigures;
  context: StoryContext;
}

export const sampleYear = ({ gitlabYear, base }: Pick<StoryContext, 'gitlabYear' | 'base'>): SampleYear => {
  const year = Number(gitlabYear);
  const reader = { username: 'sample', joinedAt: at(year - INVENTED.joined.yearsBefore, INVENTED.joined.on) };
  const sources = { ...sourcesOf(INVENTED, year), ...reader };
  return {
    figures: storyFigures(storyYear(sources, year, { diffStats: true }, new Date(Date.UTC(year + 1, 0, 1)))),
    context: { reader, gitlabYear, ...(base !== undefined && { base }) },
  };
};
