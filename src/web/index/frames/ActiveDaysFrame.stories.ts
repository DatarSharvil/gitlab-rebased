import type { Meta, StoryObj } from '@storybook/vue3-vite';
import type { StoryFigures } from '../storyFigures';
import ActiveDaysFrame from './ActiveDaysFrame.vue';
import { EDGE_CASES, FIGURES } from './figureFixtures';
import { FRAME_PARAMETERS, NARROW, onStoryBackground, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';

const activeDays = ({ activeDays, activeDaysPercent }: StoryFigures) => ({ activeDays, activeDaysPercent });

const meta = {
  component: ActiveDaysFrame,
  argTypes: { ...PROGRESS_ARG_TYPES, activeDays: { control: 'number' }, activeDaysPercent: { control: 'number' } },
  args: { ...activeDays(FIGURES.typical), progress: 1, flip: false },
  parameters: FRAME_PARAMETERS,
  decorators: [onStoryBackground],
} satisfies Meta<typeof ActiveDaysFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: activeDays(FIGURES.zero) };

export const One: Story = { args: activeDays(FIGURES.one) };

export const Typical: Story = {};

export const Large: Story = { args: activeDays(FIGURES.large) };

export const LargeNarrow: Story = { args: activeDays(FIGURES.large), globals: NARROW };

export const LargeWide: Story = { args: activeDays(FIGURES.large), globals: WIDE };

export const EveryDayActive: Story = { args: activeDays(EDGE_CASES.everyDayActive) };

export const EveryDayOfLeapYear: Story = { args: activeDays(EDGE_CASES.everyDayOfLeapYear) };

export const Flipped: Story = { args: { flip: true } };

export const CountingUp: Story = { args: { progress: 0.15 } };
