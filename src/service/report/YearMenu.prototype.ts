import type { StoryObj } from '@storybook/vue3-vite';
import YearMenuPrototype from './YearMenu.prototype.vue';

type Story = StoryObj<typeof YearMenuPrototype>;

export const sharedMeta = {
  component: YearMenuPrototype,
  args: { surface: 'story', years: ['2026', '2025'], year: '2025' },
  argTypes: { surface: { control: 'inline-radio', options: ['story', 'dashboard', 'notFound'] } },
  parameters: { layout: 'fullscreen', controls: { exclude: ['variant', 'guide'] } },
} as const;

export const storiesFor = (variant: 'A' | 'B' | 'C') =>
  ({
    journey: { args: { variant, guide: true } },
    twoYears: { args: { variant } },
    oneYear: { args: { variant, years: ['2025'], year: '2025' } },
    threeYears: { args: { variant, years: ['2027', '2026', '2025'], year: '2026' } },
    dashboard: { args: { variant, surface: 'dashboard' } },
    yearNotHeld: { args: { variant, surface: 'notFound', year: '2024' } },
    badAddress: { args: { variant, surface: 'notFound', year: undefined } },
  }) satisfies Record<string, Story>;
