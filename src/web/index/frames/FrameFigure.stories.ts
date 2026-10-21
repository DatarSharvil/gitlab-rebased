import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';

const { large } = FIGURES;
const { negativeNetLines } = EDGE_CASES;

const meta = {
  component: FrameFigure,
  argTypes: { ...PROGRESS_ARG_TYPES, value: { control: 'number' } },
  args: { value: FIGURES.typical.totalAuthoredMRs, progress: 1 },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
  render: (args) => ({
    setup: () => () =>
      h(ContentFrame, null, {
        copy: () => h(FrameFigure, args),
        visualisation: () => h('div', { class: 'gl-size-full gl-bg-alpha-light-8' }),
      }),
  }),
} satisfies Meta<typeof FrameFigure>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: { value: FIGURES.zero.totalAuthoredMRs } };

export const One: Story = { args: { value: FIGURES.one.totalAuthoredMRs } };

export const Typical: Story = {};

export const Large: Story = { args: { value: large.totalAuthoredMRs } };

export const LargeNarrow: Story = { args: { value: large.totalAuthoredMRs }, globals: NARROW };

export const LargeWide: Story = { args: { value: large.totalAuthoredMRs }, globals: WIDE };

export const NegativeNetLines: Story = {
  args: { value: negativeNetLines.totalLinesAdded - negativeNetLines.totalLinesDeleted },
};

export const CountingUp: Story = { args: { value: large.totalAuthoredMRs, progress: 0.15 } };
