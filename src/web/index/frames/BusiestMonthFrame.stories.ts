import type { Meta, StoryObj } from '@storybook/vue3-vite';
import BusiestMonthFrame from './BusiestMonthFrame.vue';
import { busiestMonthBlocks } from './busiestMonthFrame';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { contentFrameMeta, NARROW, WIDE } from './frameStorybook';

const meta = {
  title: 'Frames/Busiest month',
  ...contentFrameMeta(busiestMonthBlocks),
  component: BusiestMonthFrame,
  args: { busiestMonth: FIGURES.typical.busiestMonth, progress: 1, flip: false },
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
