import type { StoryObj } from '@storybook/vue3-vite';
import { COLLABORATION_CASES, FIXTURES } from '../figureFixtures';
import { collaborationStory, levelMeta, levelStory } from '../levelStorybook';

const meta = {
  title: 'Levels/First commit',
  ...levelMeta('first-commit'),
};

export default meta;

type Story = StoryObj<typeof meta>;

export const Arrival: Story = levelStory(FIXTURES.guardian.figures, 'arrival');
export const Playable: Story = { ...levelStory(FIXTURES.guardian.figures, 'playable'), tags: ['live'] };

export const Minimum: Story = levelStory(FIXTURES.minimum.figures);
export const Sparse: Story = levelStory(FIXTURES.sparse.figures);
export const Maximum: Story = levelStory(FIXTURES.maximum.figures);
export const Guardian: Story = levelStory(FIXTURES.guardian.figures);

export const Collaboration: Story = collaborationStory(COLLABORATION_CASES.designer.figures);
