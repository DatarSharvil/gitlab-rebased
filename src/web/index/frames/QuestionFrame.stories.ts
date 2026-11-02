import type { StoryObj } from '@storybook/vue3-vite';
import { frameMeta } from './frameStorybook';

const meta = { title: 'Frames/The question', ...frameMeta('question', 0.85) };

export default meta;

type Story = StoryObj<typeof meta>;

export const Question: Story = {};
