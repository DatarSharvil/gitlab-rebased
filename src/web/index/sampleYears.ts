import type { ContributionAction } from '~/cli/contributions/contribution_bucketing';
import type { EndCard } from './game/end/endCard';
import type { PlayedRoute } from './runPlan';
import { type StoryFigures, type StorySources, storyFigures } from './storyFigures';
import type { StoryContext } from './storyLevels';
import { storyYear } from './storyYear';

export const SAMPLE_NAMES: Record<PlayedRoute, string> = {
  code: 'Sample code year',
  collaboration: 'Sample collaboration year',
};

interface Merge {
  project: string;
  on: string;
  title: string;
  added: number;
  deleted: number;
  openDays: number;
  pipelines?: number;
  comments?: number;
}

interface InventedYear {
  joined: { yearsBefore: number; on: string };
  merges: readonly Merge[];
  reviewsByMonth: readonly number[];
  work: Record<string, Partial<Record<ContributionAction, number>>>;
  workByMonth: readonly number[];
  people: readonly string[];
  issueTitles: readonly string[];
}

const merged = (
  project: string,
  on: string,
  title: string,
  [added, deleted]: [number, number],
  openDays: number,
  more: Pick<Merge, 'pipelines' | 'comments'> = {},
): Merge => ({ project, on, title, added, deleted, openDays, ...more });

const PEOPLE = ['ada.sample', 'jun.sample', 'elif.sample', 'oskar.sample', 'priya.sample', 'mateo.sample'];

const YEARS: Record<PlayedRoute, InventedYear> = {
  code: {
    joined: { yearsBefore: 3, on: '03-14' },
    merges: [
      merged('lantern-ui', '01-20', 'Add a size option to the button', [46, 12], 2),
      merged('lantern-ui', '02-11', 'Fix the focus ring on dark backgrounds', [18, 9], 1),
      merged('harbor-docs', '03-04', 'Explain how to rotate a token', [120, 4], 3),
      merged('lantern-ui', '03-25', 'Remove the old dropdown', [15, 340], 6),
      merged('orchard', '04-15', 'Retry a failed sync once', [64, 20], 4, { pipelines: 14 }),
      merged('lantern-ui', '05-27', 'Keyboard shortcuts for the editor', [210, 35], 9, { comments: 6 }),
      merged('orchard', '06-17', 'Say why a sync stopped', [38, 6], 1),
      merged('harbor-docs', '07-08', 'Fix broken links in the setup guide', [12, 12], 1),
      merged('lantern-ui', '09-02', 'Load the settings page faster', [95, 60], 5),
      merged('lantern-ui', '09-23', 'An empty state for the pipeline list', [72, 8], 2),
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
    issueTitles: [],
  },
  collaboration: {
    joined: { yearsBefore: 5, on: '09-01' },
    merges: [],
    reviewsByMonth: [2, 2, 3, 3, 2, 2, 1, 2, 3, 3, 2, 2],
    work: {
      'lantern-ui': { commented: 70, approved: 14, design: 14, issueOpened: 5, issueClosed: 2 },
      'harbor-docs': { commented: 30, approved: 6, design: 4, issueOpened: 2, issueClosed: 1 },
      orchard: { commented: 20, approved: 5, design: 3, issueOpened: 2 },
      'meadow-cli': { commented: 8, approved: 2, issueOpened: 1 },
    },
    workByMonth: [10, 12, 18, 15, 14, 12, 7, 9, 20, 18, 16, 15],
    people: PEOPLE,
    issueTitles: [
      'Empty states for the pipeline editor',
      'Spacing drifts between the docs and the components',
      'Illustrations for the onboarding checklist',
      'Group the settings page’s related toggles',
    ],
  },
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
      reviewerUsernames: [person(index)],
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
  const issues = contributions
    .filter(({ action }) => action === 'issueOpened')
    .map(({ createdAt }, index) => {
      const commentCounts = [0, 1, 2].map((step) => ({
        author: person(index + step),
        numberOfComments: index === 0 ? 4 : 1 + step,
      }));
      return {
        createdAt,
        closedAt: null,
        state: 'opened',
        title: invented.issueTitles[index % invented.issueTitles.length] as string,
        webUrl: '',
        commentCount: commentCounts.reduce((sum, { numberOfComments }) => sum + numberOfComments, 0),
        commentCounts,
      };
    });
  return {
    authoredMergeRequests: { publicMergeRequests: merges, privateMergeRequests: [] },
    reviewedMergeRequests: { publicMergeRequests: reviewed, privateMergeRequests: [] },
    issues: { publicIssues: issues, privateIssues: [] },
    epics: { publicEpics: [], privateEpics: [] },
    contributions: { publicContributions: contributions, privateContributions: [] },
  };
};

export interface SampleYear {
  figures: StoryFigures;
  context: StoryContext;
}

export const sampleYear = (sample: PlayedRoute, { gitlabYear, base }: StoryContext): SampleYear => {
  const invented = YEARS[sample];
  const year = Number(gitlabYear);
  const reader = { username: 'sample', joinedAt: at(year - invented.joined.yearsBefore, invented.joined.on) };
  const sources = { ...sourcesOf(invented, year), ...reader };
  return {
    figures: storyFigures(storyYear(sources, year, { diffStats: true }, new Date(Date.UTC(year + 1, 0, 1)))),
    context: { reader, gitlabYear, base, sample },
  };
};

export const sampleYearCard = (card: EndCard, sample: PlayedRoute): EndCard => ({
  ...card,
  handle: SAMPLE_NAMES[sample],
  tag: 'Sample year',
});
