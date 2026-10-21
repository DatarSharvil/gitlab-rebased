import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIGURES, withheld } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';
import LinesOfCodeFrame from './LinesOfCodeFrame.vue';

const lines = ({ totalLinesAdded, totalLinesDeleted }: StoryFigures) => ({ totalLinesAdded, totalLinesDeleted });

const meta = {
  component: LinesOfCodeFrame,
  argTypes: PROGRESS_ARG_TYPES,
  args: { ...lines(FIGURES.typical), capabilities: EVERY_CAPABILITY, progress: 1, flip: true },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof LinesOfCodeFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: lines(FIGURES.zero) };

export const One: Story = { args: lines(FIGURES.one) };

export const Typical: Story = {};

export const TypicalNarrow: Story = { globals: NARROW };

export const TypicalWide: Story = { globals: WIDE };

export const Large: Story = { args: lines(FIGURES.large) };

export const LargeNarrow: Story = { args: lines(FIGURES.large), globals: NARROW };

export const LargeWide: Story = { args: lines(FIGURES.large), globals: WIDE };

export const DiffStatsWithheld: Story = { args: { capabilities: withheld('diffStats') } };

export const DiffStatsWithheldNarrow: Story = { args: { capabilities: withheld('diffStats') }, globals: NARROW };

export const NegativeNetLines: Story = { args: lines(EDGE_CASES.negativeNetLines) };

export const NegativeNetLinesNarrow: Story = { args: lines(EDGE_CASES.negativeNetLines), globals: NARROW };

export const CountingUp: Story = { args: { progress: 0.15 } };
