import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIXTURES } from './figureFixtures';
import { contentFrameMeta, stageOf } from './frameStorybook';
import ReachFrame from './ReachFrame.vue';
import { reachStage } from './reachStage';

const reach = (figures: StoryFigures) => ({
  args: { projectMerges: figures.projectMerges },
  parameters: stageOf(figures),
});

const evenly = (projects: number, merged: number) =>
  reach({
    ...FIXTURES.guardian.figures,
    projectMerges: Array.from({ length: projects }, (_, index) => ({ name: `project-${index + 1}`, merged })),
    totalMergedMRs: projects * merged,
  });

const meta = {
  title: 'Frames/Reach',
  ...contentFrameMeta((cells, { projectMerges }) => reachStage(cells, projectMerges)),
  component: ReachFrame,
  args: { projectMerges: FIXTURES.guardian.figures.projectMerges, progress: 0.5 },
} satisfies Meta<typeof ReachFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Minimum: Story = reach(FIXTURES.minimum.figures);
export const Sparse: Story = reach(FIXTURES.sparse.figures);
export const Maximum: Story = reach(FIXTURES.maximum.figures);
export const Guardian: Story = reach(FIXTURES.guardian.figures);
export const Mentor: Story = reach(FIXTURES.mentor.figures);
export const Engine: Story = reach(FIXTURES.engine.figures);
export const Pioneer: Story = reach(FIXTURES.pioneer.figures);
export const Refactorer: Story = reach(FIXTURES.refactorer.figures);
export const Artisan: Story = reach(FIXTURES.artisan.figures);

export const PrivateTopProject: Story = reach({
  ...FIXTURES.guardian.figures,
  projectMerges: FIXTURES.guardian.figures.projectMerges.map((project, index) =>
    index === 0 ? { ...project, name: null } : project,
  ),
});

export const SixtyEvenProjects: Story = evenly(60, 6);

export const NothingMerged: Story = reach(EDGE_CASES.nothingMerged);
