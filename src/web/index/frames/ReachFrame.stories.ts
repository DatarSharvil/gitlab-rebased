import type { StoryObj } from '@storybook/vue3-vite';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { figuresStory, frameMeta } from './frameStorybook';

const evenly = (projects: number, merged: number) =>
  figuresStory({
    ...FIXTURES.guardian.figures,
    projectMerges: Array.from({ length: projects }, (_, index) => ({ name: `project-${index + 1}`, merged })),
    totalMergedMRs: projects * merged,
  });

const meta = { title: 'Frames/Reach', ...frameMeta('reach', 0.5) };

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = figuresStory(FIXTURES.minimum.figures);
export const Sparse: Story = figuresStory(FIXTURES.sparse.figures);
export const Maximum: Story = figuresStory(FIXTURES.maximum.figures);
export const Guardian: Story = figuresStory(FIXTURES.guardian.figures);
export const Mentor: Story = figuresStory(FIXTURES.mentor.figures);
export const Engine: Story = figuresStory(FIXTURES.engine.figures);
export const Pioneer: Story = figuresStory(FIXTURES.pioneer.figures);
export const Refactorer: Story = figuresStory(FIXTURES.refactorer.figures);
export const Artisan: Story = figuresStory(FIXTURES.artisan.figures);

export const PrivateTopProject: Story = figuresStory({
  ...FIXTURES.guardian.figures,
  projectMerges: FIXTURES.guardian.figures.projectMerges.map((project, index) =>
    index === 0 ? { ...project, name: null } : project,
  ),
});

export const SixtyEvenProjects: Story = evenly(60, 6);

export const NothingMerged: Story = figuresStory(EDGE_CASES.nothingMerged);
