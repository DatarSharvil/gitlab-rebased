import type { StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { figuresStory, frameMeta } from './frameStorybook';

const meta = { title: 'Frames/Rhythm', ...frameMeta('rhythm', 0.5) };

export default meta;

type Story = StoryObj<typeof meta>;

const guardianWith = (overrides: Partial<StoryFigures>): Story =>
  figuresStory({ ...FIXTURES.guardian.figures, ...overrides });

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

export const SteadyYear = guardianWith({
  monthlyMerges: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 3],
  mergesPerWeek: 0.71,
  totalMergedMRs: 37,
});

export const AllInOneMonth = guardianWith({
  monthlyMerges: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 400],
  mergesPerWeek: 7.67,
  totalMergedMRs: 400,
});

export const BeatWithheld = guardianWith({ mergesPerWeek: null, longestStreak: null });
