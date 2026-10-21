import type { Meta, StoryObj } from '@storybook/vue3-vite';
import BusiestMonthFrame from './BusiestMonthFrame.vue';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';

const meta = {
  component: BusiestMonthFrame,
  argTypes: PROGRESS_ARG_TYPES,
  args: { busiestMonth: FIGURES.typical.busiestMonth, progress: 1, flip: false },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof BusiestMonthFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: { busiestMonth: FIGURES.zero.busiestMonth } };

export const One: Story = { args: { busiestMonth: FIGURES.one.busiestMonth } };

export const Typical: Story = {};

export const Flipped: Story = { args: { flip: true } };

export const Large: Story = { args: { busiestMonth: FIGURES.large.busiestMonth } };

export const LargeNarrow: Story = { args: { busiestMonth: FIGURES.large.busiestMonth }, globals: NARROW };

export const LargeWide: Story = { args: { busiestMonth: FIGURES.large.busiestMonth }, globals: WIDE };

export const NoBusiestMonth: Story = { args: { busiestMonth: EDGE_CASES.noBusiestMonth.busiestMonth } };

export const CountingUp: Story = { args: { busiestMonth: FIGURES.large.busiestMonth, progress: 0.15 } };
