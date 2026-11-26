import type { StoryObj } from '@storybook/vue3-vite';
import { COLLABORATION_CASES, COMPLEX_CASES, FIXTURES, MOMENT_CASES } from '../figureFixtures';
import { collaborationStory, levelMeta, levelStory } from '../levelStorybook';

const meta = { title: 'Levels/The complex', ...levelMeta('complex') };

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
export const IssuesAndComments: Story = levelStory(COMPLEX_CASES.linked);
export const Moment: Story = levelStory(MOMENT_CASES.public);
export const PrivateMoment: Story = levelStory(MOMENT_CASES.private);

export const Collaboration: Story = collaborationStory(COLLABORATION_CASES.designer.figures);
