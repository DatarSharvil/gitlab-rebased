import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import CycleTimeFrame from './CycleTimeFrame.vue';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';

const cycleTime = ({ averageMRCycleTime, totalMergedMRs }: StoryFigures) => ({ averageMRCycleTime, totalMergedMRs });

const meta = {
  component: CycleTimeFrame,
  argTypes: { ...PROGRESS_ARG_TYPES },
  args: { ...cycleTime(FIGURES.typical), progress: 1, flip: false },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof CycleTimeFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: cycleTime(FIGURES.zero) };

export const One: Story = { args: cycleTime(FIGURES.one) };

export const Typical: Story = {};

export const TypicalFlipped: Story = { args: { flip: true } };

export const Large: Story = { args: cycleTime(FIGURES.large) };

export const LargeNarrow: Story = { args: cycleTime(FIGURES.large), globals: NARROW };

export const LargeWide: Story = { args: cycleTime(FIGURES.large), globals: WIDE };

export const NoMergedMrs: Story = { args: cycleTime(EDGE_CASES.noMergedMRs) };

export const ZeroCycleTime: Story = { args: cycleTime(EDGE_CASES.zeroCycleTime) };

export const CountingUp: Story = { args: { progress: 0.15 } };
