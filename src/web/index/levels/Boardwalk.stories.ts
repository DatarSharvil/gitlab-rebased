import type { StoryObj } from '@storybook/vue3-vite';
import { COLLABORATION_CASES, EDGE_CASES, FIXTURES, MOMENT_CASES, ROUTE_CASES } from '../figureFixtures';
import { levelMeta, levelStory, readerStory, visitorStory } from '../levelStorybook';

const meta = { title: 'Levels/Boardwalk', ...levelMeta('boardwalk') };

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

export const Visitor: Story = visitorStory(FIXTURES.guardian.figures);
export const Moment: Story = levelStory(MOMENT_CASES.public);
export const PrivateMoment: Story = levelStory(MOMENT_CASES.private);

export const NoMerge: Story = levelStory(COLLABORATION_CASES.designer.figures);
export const NothingToCount: Story = levelStory(EDGE_CASES.nothingMerged);
export const PrivateYear: Story = readerStory(ROUTE_CASES.private);
