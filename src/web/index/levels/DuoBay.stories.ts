import type { StoryObj } from '@storybook/vue3-vite';
import { DUO_CASES, FIXTURES } from '../figureFixtures';
import { levelMeta, levelStory } from '../levelStorybook';

const meta = { title: 'Levels/Duo bay', ...levelMeta('duo-bay') };

export default meta;

type Story = StoryObj<typeof meta>;

export const Arrival: Story = levelStory(DUO_CASES.reviewed, 'arrival');
export const Playable: Story = { ...levelStory(DUO_CASES.reviewed, 'playable'), tags: ['live'] };

export const Minimum: Story = levelStory(DUO_CASES.once);
export const Duo: Story = levelStory(DUO_CASES.reviewed);
export const HeavyDuo: Story = levelStory(DUO_CASES.heavy);
export const NothingToCount: Story = levelStory(FIXTURES.guardian.figures);
