import { type Capability, EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { daysInYear } from '../../figures/activity';
import { NOT_AVAILABLE, type StoryFigures } from '../storyFigures';

export const FIXTURE_YEAR = '2026';

export const LEAP_YEAR = '2028';

const MILLION = 1_000_000;

const ZERO: StoryFigures = {
  totalAuthoredMRs: 0,
  totalReviewedMRs: 0,
  totalIssues: 0,
  totalEpics: 0,
  totalLinesAdded: 0,
  totalLinesDeleted: 0,
  uniqueProjects: 0,
  uniqueCollaborators: 0,
  topLanguages: [],
  activeDays: 0,
  activeDaysPercent: 0,
  busiestMonth: { month: NOT_AVAILABLE, count: 0 },
  mostActiveProject: [NOT_AVAILABLE, 0],
  totalComments: 0,
  averageMRCycleTime: 0,
  totalMergedMRs: 0,
};

export const figures = (
  overrides: Partial<Omit<StoryFigures, 'activeDaysPercent'>> = {},
  year: string | number = FIXTURE_YEAR,
): StoryFigures => {
  const built = { ...ZERO, ...overrides };
  return { ...built, activeDaysPercent: Math.round((built.activeDays / daysInYear(year)) * 100) };
};

export const FIGURES = {
  zero: figures(),
  one: figures({
    totalAuthoredMRs: 1,
    totalReviewedMRs: 1,
    totalIssues: 1,
    totalEpics: 1,
    totalLinesAdded: 1,
    totalLinesDeleted: 1,
    uniqueProjects: 1,
    uniqueCollaborators: 1,
    topLanguages: [['.ts', 1]],
    activeDays: 1,
    busiestMonth: { month: 'March 2026', count: 1 },
    mostActiveProject: ['gitlab-rebased', 1],
    totalComments: 1,
    averageMRCycleTime: 1,
    totalMergedMRs: 1,
  }),
  typical: figures({
    totalAuthoredMRs: 39,
    totalReviewedMRs: 103,
    totalIssues: 17,
    totalEpics: 4,
    totalLinesAdded: 2289,
    totalLinesDeleted: 1418,
    uniqueProjects: 9,
    uniqueCollaborators: 22,
    topLanguages: [
      ['.ts', 412],
      ['.vue', 188],
      ['.md', 64],
      ['.rb', 41],
      ['.yml', 23],
      ['.css', 12],
    ],
    activeDays: 187,
    busiestMonth: { month: 'March 2026', count: 8 },
    mostActiveProject: ['gitlab-rebased', 21],
    totalComments: 241,
    averageMRCycleTime: 31,
    totalMergedMRs: 34,
  }),
  large: figures({
    totalAuthoredMRs: MILLION,
    totalReviewedMRs: MILLION,
    totalIssues: MILLION,
    totalEpics: MILLION,
    totalLinesAdded: MILLION,
    totalLinesDeleted: MILLION,
    uniqueProjects: MILLION,
    uniqueCollaborators: MILLION,
    topLanguages: ['.ts', '.vue', '.md', '.rb', '.yml', '.css'].map((extension) => [extension, MILLION]),
    activeDays: daysInYear(FIXTURE_YEAR),
    busiestMonth: { month: 'September 2026', count: MILLION },
    mostActiveProject: ['gitlab-rebased', MILLION],
    totalComments: MILLION,
    averageMRCycleTime: MILLION,
    totalMergedMRs: MILLION,
  }),
};

const { typical } = FIGURES;

const typicalWith = (overrides: Partial<StoryFigures>, year: string = FIXTURE_YEAR): StoryFigures =>
  figures({ ...typical, ...overrides }, year);

export const EDGE_CASES = {
  negativeNetLines: typicalWith({ totalLinesAdded: 1418, totalLinesDeleted: 2289 }),
  everyDayActive: typicalWith({ activeDays: daysInYear(FIXTURE_YEAR) }),
  everyDayOfLeapYear: typicalWith(
    { activeDays: daysInYear(LEAP_YEAR), busiestMonth: { month: 'March 2028', count: 8 } },
    LEAP_YEAR,
  ),
  noBusiestMonth: typicalWith({ busiestMonth: { month: NOT_AVAILABLE, count: 0 } }),
  noProject: typicalWith({ mostActiveProject: [NOT_AVAILABLE, 0] }),
  longProjectName: typicalWith({
    mostActiveProject: ['frontend-platform-design-system-component-library-migration-tooling', 21],
  }),
  singleProject: typicalWith({ uniqueProjects: 1 }),
  noMergedMRs: typicalWith({ totalMergedMRs: 0, averageMRCycleTime: 0 }),
  zeroCycleTime: typicalWith({ averageMRCycleTime: 0 }),
  noLanguages: typicalWith({ topLanguages: [] }),
  oneLanguage: typicalWith({ topLanguages: [['.ts', 412]] }),
  longLanguageNames: typicalWith({
    topLanguages: [
      ['.rst', 412],
      ['.wasm', 188],
      ['.ps1', 64],
      ['.m', 41],
    ],
  }),
  reviewsWithoutComments: typicalWith({ totalComments: 0 }),
  moreCommentsThanReviews: typicalWith({ totalReviewedMRs: 12, totalComments: 241 }),
  issuesWithoutEpics: typicalWith({ totalEpics: 0 }),
} satisfies Record<string, StoryFigures>;

export const withheld = (...capabilities: Capability[]): RunCapabilities => ({
  ...EVERY_CAPABILITY,
  ...Object.fromEntries(capabilities.map((capability) => [capability, false])),
});

export const PERSONALITIES = {
  guardian: typical,
  mentor: { ...typical, totalReviewedMRs: 60 },
  machine: { ...typical, totalAuthoredMRs: 140 },
  builder: { ...typical, totalReviewedMRs: 30, totalLinesDeleted: 900 },
  refactorer: { ...typical, totalReviewedMRs: 30, totalLinesAdded: 1418, totalLinesDeleted: 2289 },
  artisan: { ...typical, totalReviewedMRs: 30 },
} satisfies Record<string, StoryFigures>;
