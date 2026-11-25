import type { StoryObj } from '@storybook/vue3-vite';
import { DUO_CASES, EDGE_CASES, FIXTURES, MOMENT_CASES } from '../figureFixtures';
import { stiltVillage } from '../game/levels/stiltVillage';
import { stiltVillageRoute } from '../game/levels/stiltVillageRoute';
import { levelMeta, levelStory } from '../levelStorybook';

const meta = {
  title: 'Levels/Stilt village',
  ...levelMeta({ id: 'stilt-village', build: stiltVillage, route: stiltVillageRoute }),
};

export default meta;

type Story = StoryObj<typeof meta>;

export const Arrival: Story = levelStory(FIXTURES.guardian.figures, 'arrival');
export const Playable: Story = { ...levelStory(FIXTURES.guardian.figures, 'playable'), tags: ['live'] };

export const Minimum: Story = levelStory(FIXTURES.minimum.figures);
export const Maximum: Story = levelStory(FIXTURES.maximum.figures);
export const Guardian: Story = levelStory(FIXTURES.guardian.figures);
export const Mentor: Story = levelStory(FIXTURES.mentor.figures);
export const Engine: Story = levelStory(FIXTURES.engine.figures);
export const Pioneer: Story = levelStory(FIXTURES.pioneer.figures);
export const Refactorer: Story = levelStory(FIXTURES.refactorer.figures);
export const Artisan: Story = levelStory(FIXTURES.artisan.figures);

export const NothingMerged: Story = levelStory(EDGE_CASES.nothingMerged);

export const Duo: Story = levelStory(DUO_CASES.reviewed);
export const Moment: Story = levelStory(MOMENT_CASES.public);
