import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { contentFrameMeta, NARROW, WIDE } from './frameStorybook';
import TopProjectFrame from './TopProjectFrame.vue';
import { topProjectBlocks } from './topProjectFrame';

const project = (figures: { mostActiveProject: [string, number] }) => ({
  mostActiveProject: figures.mostActiveProject,
});

const meta = {
  title: 'Frames/Top project',
  ...contentFrameMeta(topProjectBlocks),
  component: TopProjectFrame,
  args: { ...project(FIGURES.typical), progress: 1, flip: false },
} satisfies Meta<typeof TopProjectFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: project(FIGURES.zero) };

export const One: Story = { args: project(FIGURES.one) };

export const Typical: Story = {};

export const TypicalNarrow: Story = { globals: NARROW };

export const TypicalWide: Story = { globals: WIDE };

export const Flipped: Story = { args: { flip: true }, globals: WIDE };

export const Large: Story = { args: project(FIGURES.large) };

export const LargeNarrow: Story = { args: project(FIGURES.large), globals: NARROW };

export const LargeWide: Story = { args: project(FIGURES.large), globals: WIDE };

export const NoProject: Story = { args: project(EDGE_CASES.noProject) };

export const LongProjectNameNarrow: Story = { args: project(EDGE_CASES.longProjectName), globals: NARROW };

export const LongProjectNameWide: Story = { args: project(EDGE_CASES.longProjectName), globals: WIDE };

export const CountingUp: Story = { args: { ...project(FIGURES.large), progress: 0.15 } };
