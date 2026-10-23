import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { contentFrameMeta, stageOf } from './frameStorybook';
import RhythmFrame from './RhythmFrame.vue';
import { rhythmStage } from './rhythmStage';

const rhythm = ({ monthlyMerges, mergesPerWeek, longestStreak }: StoryFigures) => ({
  monthlyMerges,
  mergesPerWeek,
  longestStreak,
});

const meta = {
  title: 'Frames/Rhythm',
  ...contentFrameMeta((cells, { monthlyMerges }) => rhythmStage(cells, monthlyMerges)),
  component: RhythmFrame,
  args: { ...rhythm(FIXTURES.guardian.figures), progress: 0.5 },
} satisfies Meta<typeof RhythmFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

const reader = (figures: StoryFigures): Story => ({ args: rhythm(figures), parameters: stageOf(figures) });

const guardianWith = (overrides: Partial<StoryFigures>): StoryFigures => ({
  ...FIXTURES.guardian.figures,
  ...overrides,
});

export const Minimum = reader(FIXTURES.minimum.figures);
export const Sparse = reader(FIXTURES.sparse.figures);
export const Maximum = reader(FIXTURES.maximum.figures);
export const Guardian = reader(FIXTURES.guardian.figures);
export const Mentor = reader(FIXTURES.mentor.figures);
export const Engine = reader(FIXTURES.engine.figures);
export const Pioneer = reader(FIXTURES.pioneer.figures);
export const Refactorer = reader(FIXTURES.refactorer.figures);
export const Artisan = reader(FIXTURES.artisan.figures);

export const NothingMerged = reader(EDGE_CASES.nothingMerged);

export const SteadyYear = reader(
  guardianWith({ monthlyMerges: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 3], mergesPerWeek: 0.71, totalMergedMRs: 37 }),
);

export const AllInOneMonth = reader(
  guardianWith({ monthlyMerges: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 400], mergesPerWeek: 7.67, totalMergedMRs: 400 }),
);

export const BeatWithheld = reader(guardianWith({ mergesPerWeek: null, longestStreak: null }));
