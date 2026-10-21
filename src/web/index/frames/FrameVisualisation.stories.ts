import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';

const { large } = FIGURES;
const { negativeNetLines } = EDGE_CASES;

const mergeRequests = (value: number) => ({
  value,
  label: `A grid lit in proportion to ${value.toLocaleString('en-US')} merge requests`,
  caption: `${value.toLocaleString('en-US')} merge requests shipped`,
});

const meta = {
  component: FrameVisualisation,
  argTypes: { ...PROGRESS_ARG_TYPES, value: { control: 'number' } },
  args: { ...mergeRequests(FIGURES.typical.totalAuthoredMRs), progress: 1 },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
  render: (args) => ({
    setup: () => () =>
      h(ContentFrame, null, {
        copy: () => h(FrameFigure, { value: args.value, progress: args.progress }),
        visualisation: () => h(FrameVisualisation, args),
      }),
  }),
} satisfies Meta<typeof FrameVisualisation>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: mergeRequests(FIGURES.zero.totalAuthoredMRs) };

export const One: Story = { args: mergeRequests(FIGURES.one.totalAuthoredMRs) };

export const Typical: Story = {};

export const Large: Story = { args: mergeRequests(large.totalAuthoredMRs) };

export const LargeNarrow: Story = { args: mergeRequests(large.totalAuthoredMRs), globals: NARROW };

export const LargeWide: Story = { args: mergeRequests(large.totalAuthoredMRs), globals: WIDE };

export const NegativeNetLines: Story = {
  args: {
    value: negativeNetLines.totalLinesAdded - negativeNetLines.totalLinesDeleted,
    label: 'A grid lit in proportion to 871 more lines deleted than added',
    caption: '871 more lines deleted than added',
  },
};

export const FillingUp: Story = { args: { ...mergeRequests(large.totalAuthoredMRs), progress: 0.5 } };

export const WithoutCaption: Story = { args: { caption: undefined } };
