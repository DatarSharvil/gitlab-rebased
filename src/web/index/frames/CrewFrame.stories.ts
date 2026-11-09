import type { StoryObj } from '@storybook/vue3-vite';
import { FIXTURES } from '../figureFixtures';
import { figuresStory, frameMeta } from './frameStorybook';

const meta = { title: 'Frames/The crew', ...frameMeta('crew', 0.85) };

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = figuresStory({ ...FIXTURES.minimum.figures, duoReviewedMRs: 1 });
export const Guardian: Story = figuresStory({ ...FIXTURES.guardian.figures, duoReviewedMRs: 9 });
export const Maximum: Story = figuresStory({ ...FIXTURES.maximum.figures, duoReviewedMRs: 640 });
