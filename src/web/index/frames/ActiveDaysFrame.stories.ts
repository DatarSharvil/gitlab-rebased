import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { daysInYear } from '../../figures/activity';
import ActiveDaysFrame from './ActiveDaysFrame.vue';
import { activeDaysBlocks } from './activeDaysFrame';
import { FIGURES, FIXTURE_YEAR, LEAP_YEAR } from './figureFixtures';
import { contentFrameMeta, NARROW, PROGRESS_ARG_TYPES, WIDE } from './frameStorybook';

const activeDays = ({ activeDays }: { activeDays: number }, gitlabYear = FIXTURE_YEAR) => ({ activeDays, gitlabYear });

const meta = {
  title: 'Frames/Active days',
  ...contentFrameMeta(activeDaysBlocks),
  component: ActiveDaysFrame,
  argTypes: { ...PROGRESS_ARG_TYPES, activeDays: { control: 'number' }, gitlabYear: { control: 'text' } },
  args: { ...activeDays(FIGURES.typical), progress: 1, flip: false },
} satisfies Meta<typeof ActiveDaysFrame>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Zero: Story = { args: activeDays(FIGURES.zero) };

export const One: Story = { args: activeDays(FIGURES.one) };

export const Typical: Story = {};

export const Large: Story = { args: activeDays(FIGURES.large) };

export const LargeNarrow: Story = { args: activeDays(FIGURES.large), globals: NARROW };

export const LargeWide: Story = { args: activeDays(FIGURES.large), globals: WIDE };

export const EveryDayActive: Story = { args: activeDays({ activeDays: daysInYear(FIXTURE_YEAR) }) };

export const AllButOneDay: Story = { args: activeDays({ activeDays: daysInYear(FIXTURE_YEAR) - 1 }) };

export const EveryDayOfLeapYear: Story = { args: activeDays({ activeDays: daysInYear(LEAP_YEAR) }, LEAP_YEAR) };

export const Flipped: Story = { args: { flip: true } };

export const CountingUp: Story = { args: { progress: 0.15 } };
