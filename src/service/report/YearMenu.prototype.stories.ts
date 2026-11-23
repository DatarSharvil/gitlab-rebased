import type { Meta, StoryObj } from '@storybook/vue3-vite';
import YearMenuPrototype from './YearMenu.prototype.vue';

const meta = {
  title: 'Prototypes/Year menu',
  component: YearMenuPrototype,
  args: { variant: 'A', surface: 'story', years: ['2026', '2025'], year: '2025' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['A', 'B', 'C'] },
    surface: { control: 'inline-radio', options: ['story', 'dashboard', 'notFound'] },
  },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof YearMenuPrototype>;

export default meta;

type Story = StoryObj<typeof meta>;

const ONE = { years: ['2025'], year: '2025' };
const THREE = { years: ['2027', '2026', '2025'], year: '2026' };
const DASHBOARD = { surface: 'dashboard' } as const;
const YEAR_NOT_HELD = { surface: 'notFound', year: '2024' } as const;
const BAD_ADDRESS = { surface: 'notFound', year: undefined } as const;

export const AChipTwoYears: Story = { args: { variant: 'A' } };
export const AChipOneYear: Story = { args: { variant: 'A', ...ONE } };
export const AChipThreeYears: Story = { args: { variant: 'A', ...THREE } };
export const AChipDashboard: Story = { args: { variant: 'A', ...DASHBOARD } };
export const AChipYearNotHeld: Story = { args: { variant: 'A', ...YEAR_NOT_HELD } };
export const AChipBadAddress: Story = { args: { variant: 'A', ...BAD_ADDRESS } };

export const BSegmentsTwoYears: Story = { args: { variant: 'B' } };
export const BSegmentsOneYear: Story = { args: { variant: 'B', ...ONE } };
export const BSegmentsThreeYears: Story = { args: { variant: 'B', ...THREE } };
export const BSegmentsDashboard: Story = { args: { variant: 'B', ...DASHBOARD } };
export const BSegmentsYearNotHeld: Story = { args: { variant: 'B', ...YEAR_NOT_HELD } };
export const BSegmentsBadAddress: Story = { args: { variant: 'B', ...BAD_ADDRESS } };

export const CPillTwoYears: Story = { args: { variant: 'C' } };
export const CPillOneYear: Story = { args: { variant: 'C', ...ONE } };
export const CPillThreeYears: Story = { args: { variant: 'C', ...THREE } };
export const CPillDashboard: Story = { args: { variant: 'C', ...DASHBOARD } };
export const CPillYearNotHeld: Story = { args: { variant: 'C', ...YEAR_NOT_HELD } };
export const CPillBadAddress: Story = { args: { variant: 'C', ...BAD_ADDRESS } };
