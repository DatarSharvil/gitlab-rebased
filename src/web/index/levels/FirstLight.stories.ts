import type { StoryObj } from '@storybook/vue3-vite';
import type { DayPart } from '../../figures/activity';
import { EDGE_CASES, FIXTURES } from '../figureFixtures';
import { firstLight } from '../game/levels/firstLight';
import { firstLightRoute } from '../game/levels/firstLightRoute';
import { levelMeta, levelStory, visitorStory } from '../levelStorybook';
import type { StoryFigures } from '../storyFigures';

const meta = {
  title: 'Levels/First light',
  ...levelMeta({ id: 'first-light', build: firstLight, route: firstLightRoute }),
};

export default meta;

type Story = StoryObj<typeof meta>;

const PEAK: Record<DayPart, number> = { night: 2, morning: 9, afternoon: 15, evening: 21 };

const busiestIn = (busiest: DayPart): StoryFigures => ({
  ...FIXTURES.guardian.figures,
  hourly: Array.from({ length: 24 }, (_, hour) => (Math.abs(hour - PEAK[busiest]) <= 1 ? 6 : 1)),
});

export const Arrival: Story = levelStory(FIXTURES.guardian.figures, 'arrival');
export const Playable: Story = { ...levelStory(FIXTURES.guardian.figures, 'playable'), tags: ['live'] };

export const Minimum: Story = levelStory(FIXTURES.minimum.figures);
export const Sparse: Story = levelStory(FIXTURES.sparse.figures);
export const Maximum: Story = levelStory(FIXTURES.maximum.figures);
export const Guardian: Story = levelStory(FIXTURES.guardian.figures);
export const Mentor: Story = levelStory(FIXTURES.mentor.figures);
export const Engine: Story = levelStory(FIXTURES.engine.figures);
export const Pioneer: Story = levelStory(FIXTURES.pioneer.figures);
export const Refactorer: Story = levelStory(FIXTURES.refactorer.figures);
export const Artisan: Story = levelStory(FIXTURES.artisan.figures);

export const NothingMerged: Story = levelStory(EDGE_CASES.nothingMerged);

export const Night: Story = levelStory(busiestIn('night'));
export const Morning: Story = levelStory(busiestIn('morning'));
export const Evening: Story = levelStory(busiestIn('evening'));

export const Visitor: Story = visitorStory(busiestIn('morning'));
