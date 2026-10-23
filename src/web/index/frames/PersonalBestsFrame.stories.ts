import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { contentFrameMeta, stageOf } from './frameStorybook';
import PersonalBestsFrame from './PersonalBestsFrame.vue';
import { personalBestsStage } from './personalBestsStage';

const bests = ({
  fastestMergeHours,
  medianMergeHours,
  longestStreak,
  medianStreakDays,
  longestOpen,
  medianOpenDays,
}: StoryFigures) => ({
  fastestMergeHours,
  medianMergeHours,
  longestStreak,
  medianStreakDays,
  longestOpen,
  medianOpenDays,
});

const of = (figures: StoryFigures) => ({ args: bests(figures), parameters: stageOf(figures) });

const meta = {
  title: 'Frames/Personal bests',
  ...contentFrameMeta(personalBestsStage),
  component: PersonalBestsFrame,
  args: { ...bests(FIXTURES.guardian.figures), progress: 0.5 },
} satisfies Meta<typeof PersonalBestsFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = of(FIXTURES.minimum.figures);
export const Sparse: Story = of(FIXTURES.sparse.figures);
export const Maximum: Story = of(FIXTURES.maximum.figures);
export const Guardian: Story = of(FIXTURES.guardian.figures);
export const Mentor: Story = of(FIXTURES.mentor.figures);
export const Engine: Story = of(FIXTURES.engine.figures);
export const Pioneer: Story = of(FIXTURES.pioneer.figures);
export const Refactorer: Story = of(FIXTURES.refactorer.figures);
export const Artisan: Story = of(FIXTURES.artisan.figures);

export const NothingMerged: Story = of(EDGE_CASES.nothingMerged);

export const NoBests: Story = of({ ...EDGE_CASES.nothingMerged, longestStreak: null, medianStreakDays: null });

export const TripToMars: Story = of({
  ...FIXTURES.guardian.figures,
  fastestMergeHours: 14 / 60,
  medianMergeHours: 50.4,
  longestStreak: { days: 9, from: '2026-03-02', to: '2026-03-10' },
  medianStreakDays: 3,
  longestOpen: { days: 214 },
  medianOpenDays: 6,
});
