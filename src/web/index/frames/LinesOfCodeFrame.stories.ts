import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIGURES, withheld } from './figureFixtures';
import { contentFrameMeta } from './frameStorybook';
import LinesOfCodeFrame from './LinesOfCodeFrame.vue';
import { linesOfCodeBlocks } from './linesOfCodeFrame';

const lines = ({ totalLinesAdded, totalLinesDeleted }: StoryFigures) => ({ totalLinesAdded, totalLinesDeleted });

const meta = {
  title: 'Frames/Lines of code',
  ...contentFrameMeta(linesOfCodeBlocks),
  component: LinesOfCodeFrame,
  args: { ...lines(FIGURES.typical), capabilities: EVERY_CAPABILITY, progress: 1, flip: true },
} satisfies Meta<typeof LinesOfCodeFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: lines(FIGURES.zero) };

export const One: Story = { args: lines(FIGURES.one) };

export const Typical: Story = {};

export const Large: Story = { args: lines(FIGURES.large) };

export const DiffStatsWithheld: Story = { args: { capabilities: withheld('diffStats') } };

export const NegativeNetLines: Story = { args: lines(EDGE_CASES.negativeNetLines) };
