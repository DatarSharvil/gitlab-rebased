import type { StoryObj } from '@storybook/vue3-vite';
import { COLLABORATION_CASES } from '../figureFixtures';
import { collaborationStory, levelMeta } from '../levelStorybook';

const meta = { title: 'Levels/The studio', ...levelMeta('studio') };

export default meta;

type Story = StoryObj<typeof meta>;

const { designer, approver } = COLLABORATION_CASES;

export const Arrival: Story = collaborationStory(designer.figures, 'arrival');
export const Playable: Story = { ...collaborationStory(designer.figures, 'playable'), tags: ['live'] };

export const Designs: Story = collaborationStory(designer.figures);
export const Approvals: Story = collaborationStory(approver.figures);
