import type { StoryObj } from '@storybook/vue3-vite';
import { ROUTE_CASES } from '../figureFixtures';
import { levelMeta, readerStory } from '../levelStorybook';

const meta = {
  title: 'Levels/Day one',
  ...levelMeta('first-commit'),
};

export default meta;

type Story = StoryObj<typeof meta>;

export const Arrival: Story = readerStory(ROUTE_CASES.privateAwarded, 'arrival');
export const Playable: Story = { ...readerStory(ROUTE_CASES.privateAwarded, 'playable'), tags: ['live'] };

export const Awarded: Story = readerStory(ROUTE_CASES.privateAwarded);
export const NoAward: Story = readerStory(ROUTE_CASES.private);
