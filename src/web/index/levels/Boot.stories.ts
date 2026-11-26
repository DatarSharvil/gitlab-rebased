import type { StoryObj } from '@storybook/vue3-vite';
import { EDGE_CASES, FIXTURES, ROUTE_CASES } from '../figureFixtures';
import { levelMeta, levelStory, visitorStory } from '../levelStorybook';

const meta = { title: 'Levels/Boot', ...levelMeta('boot') };

export default meta;

type Story = StoryObj<typeof meta>;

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

export const SampleCodeYear: Story = {
  args: { moment: 'arrival' },
  parameters: { figures: ROUTE_CASES.private.figures, reader: ROUTE_CASES.private.subject, journey: 'sample-code' },
};

export const RotatePrompt: Story = levelStory(FIXTURES.guardian.figures);

export const Visitor: Story = visitorStory(FIXTURES.guardian.figures);
