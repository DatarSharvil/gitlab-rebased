import type { StoryObj } from '@storybook/vue3-vite';
import { COLLABORATION_CASES, DUO_CASES, EDGE_CASES, FIXTURES, linesWithheld, ROUTE_CASES } from '../figureFixtures';
import { collaborationStory, levelMeta, levelStory, readerStory } from '../levelStorybook';

const meta = {
  title: 'Levels/Your class',
  ...levelMeta('your-class'),
};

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

export const LinesWithheld: Story = levelStory(linesWithheld(FIXTURES.guardian).figures);
export const NothingMerged: Story = levelStory(EDGE_CASES.nothingMerged);
export const Duo: Story = levelStory(DUO_CASES.reviewed);
export const PrivateYear: Story = readerStory(ROUTE_CASES.private);

export const Collaboration: Story = collaborationStory(COLLABORATION_CASES.designer.figures);
