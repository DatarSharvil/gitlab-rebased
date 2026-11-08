import type { StoryObj } from '@storybook/vue3-vite';
import { FIXTURES } from '../frames/figureFixtures';
import { bigClimb } from '../game/levels/bigClimb';
import { bigClimbRoute } from '../game/levels/bigClimbRoute';
import { levelMeta, levelStory } from '../levelStorybook';

const meta = {
  title: 'Levels/The big climb',
  ...levelMeta({ id: 'big-climb', build: bigClimb, route: bigClimbRoute }),
};

export default meta;

type Story = StoryObj<typeof meta>;

export const Arrival: Story = levelStory(FIXTURES.guardian.figures, 'arrival');
export const Playable: Story = levelStory(FIXTURES.guardian.figures, 'playable');

export const Minimum: Story = levelStory(FIXTURES.minimum.figures);
export const Sparse: Story = levelStory(FIXTURES.sparse.figures);
export const Maximum: Story = levelStory(FIXTURES.maximum.figures);
export const Guardian: Story = levelStory(FIXTURES.guardian.figures);
