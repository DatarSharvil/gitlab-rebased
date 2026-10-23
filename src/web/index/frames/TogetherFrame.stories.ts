import type { StoryObj } from '@storybook/vue3-vite';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { figuresStory, frameMeta } from './frameStorybook';

const meta = { title: 'Frames/Together', ...frameMeta('together', 0.8) };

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

const top = FIXTURES.guardian.figures.topCollaborators;

export const OneStandsOut: Story = {
  name: 'One stands out',
  ...figuresStory({ ...FIXTURES.guardian.figures, topCollaborators: top.slice(0, 1) }),
};

export const OneFullRing: Story = {
  name: 'One full ring',
  ...figuresStory({ ...FIXTURES.guardian.figures, topCollaborators: top.slice(0, 3) }),
};

export const NothingMerged: Story = figuresStory(EDGE_CASES.nothingMerged);
