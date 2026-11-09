import type { StoryObj } from '@storybook/vue3-vite';
import { FIXTURES, linesWithheld } from '../figureFixtures';
import { figuresStory, frameMeta } from './frameStorybook';

const meta = { title: 'Frames/Your builder type', ...frameMeta('builder-type', 0.85) };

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
export const LinesWithheld: Story = figuresStory(linesWithheld(FIXTURES.guardian).figures);
