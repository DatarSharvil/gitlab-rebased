import type { StoryObj } from '@storybook/vue3-vite';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { figuresStory, frameMeta } from './frameStorybook';

const meta = { title: 'Frames/Personal bests', ...frameMeta('personal-bests', 0.5) };

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = figuresStory(FIXTURES.minimum.figures);
export const Sparse: Story = figuresStory(FIXTURES.sparse.figures);
export const Maximum: Story = figuresStory(FIXTURES.maximum.figures);
export const Guardian: Story = figuresStory(FIXTURES.guardian.figures);
export const Mentor: Story = figuresStory(FIXTURES.mentor.figures);
export const Engine: Story = figuresStory(FIXTURES.engine.figures);
export const Pioneer: Story = figuresStory(FIXTURES.pioneer.figures);
export const Refactorer: Story = figuresStory(FIXTURES.refactorer.figures);
export const Artisan: Story = figuresStory(FIXTURES.artisan.figures);

export const NothingMerged: Story = figuresStory(EDGE_CASES.nothingMerged);

export const NoBests: Story = figuresStory({
  ...EDGE_CASES.nothingMerged,
  longestStreak: null,
  medianStreakDays: null,
});

export const TripToMars: Story = figuresStory({
  ...FIXTURES.guardian.figures,
  fastestMergeHours: 14 / 60,
  medianMergeHours: 50.4,
  longestStreak: { days: 9, from: '2026-03-02', to: '2026-03-10' },
  medianStreakDays: 3,
  longestOpen: { days: 214 },
  medianOpenDays: 6,
});
