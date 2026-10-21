import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import type { StoryFigures } from '../storyFigures';
import { EDGE_CASES, FIGURES, withheld } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';
import IssuesEpicsFrame from './IssuesEpicsFrame.vue';

const slice = ({ totalIssues, totalEpics }: StoryFigures) => ({ totalIssues, totalEpics });

const meta = {
  component: IssuesEpicsFrame,
  argTypes: PROGRESS_ARG_TYPES,
  args: { ...slice(FIGURES.typical), capabilities: EVERY_CAPABILITY, progress: 1, flip: false },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof IssuesEpicsFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: slice(FIGURES.zero) };

export const One: Story = { args: slice(FIGURES.one) };

export const Typical: Story = {};

export const Large: Story = { args: slice(FIGURES.large) };

export const LargeNarrow: Story = { args: slice(FIGURES.large), globals: NARROW };

export const LargeWide: Story = { args: slice(FIGURES.large), globals: WIDE };

export const EpicsWithheld: Story = { args: { capabilities: withheld('epics') } };

export const IssuesWithoutEpics: Story = { args: slice(EDGE_CASES.issuesWithoutEpics) };

export const Flipped: Story = { args: { flip: true } };
