import type { StoryObj } from '@storybook/vue3-vite';
import { FIXTURES } from '../figureFixtures';
import { firstCommit } from '../game/levels/firstCommit';
import { firstCommitRoute } from '../game/levels/firstCommitRoute';
import { levelMeta, levelStory } from '../levelStorybook';

const meta = {
  title: 'Levels/First commit',
  ...levelMeta({ id: 'first-commit', build: firstCommit, route: firstCommitRoute }),
};

export default meta;

type Story = StoryObj<typeof meta>;

export const Arrival: Story = levelStory(FIXTURES.guardian.figures, 'arrival');
export const Playable: Story = { ...levelStory(FIXTURES.guardian.figures, 'playable'), tags: ['live'] };

export const Minimum: Story = levelStory(FIXTURES.minimum.figures);
export const Sparse: Story = levelStory(FIXTURES.sparse.figures);
export const Maximum: Story = levelStory(FIXTURES.maximum.figures);
export const Guardian: Story = levelStory(FIXTURES.guardian.figures);
