import type { StoryObj } from '@storybook/vue3-vite';
import { SERVICE_REPLIES } from './YearMenu.fixtures.prototype';
import YearMenuPrototype, { type Variant } from './YearMenu.prototype.vue';

type Story = StoryObj<typeof YearMenuPrototype>;

const VIEWPORTS = {
  desktop: { name: 'Desktop 1280', styles: { width: '1280px', height: '800px' }, type: 'desktop' },
  phone: { name: 'Phone 375', styles: { width: '375px', height: '667px' }, type: 'mobile' },
};

const ON_A_PHONE = { viewport: { value: 'phone', isRotated: false } };

export const sharedMeta = {
  component: YearMenuPrototype,
  args: { surface: 'story', held: 2, year: '2026' },
  argTypes: {
    surface: { control: 'inline-radio', options: ['home', 'story', 'dashboard', 'notFound'] },
    held: { control: 'inline-radio', options: [1, 2, 3] },
  },
  parameters: {
    layout: 'fullscreen',
    replies: SERVICE_REPLIES,
    viewport: { options: VIEWPORTS },
    controls: { exclude: ['variant', 'guide'] },
  },
} as const;

export const storiesFor = (variant: Variant) =>
  ({
    journey: { args: { variant, guide: true } },
    journeyOnAPhone: { args: { variant, guide: true }, globals: ON_A_PHONE },
    home: { args: { variant, surface: 'home' } },
    homeOnAPhone: { args: { variant, surface: 'home' }, globals: ON_A_PHONE },
    oneYear: { args: { variant, held: 1, year: '2025' } },
    threeYearsOnAPhone: { args: { variant, held: 3, year: '2027' }, globals: ON_A_PHONE },
    dashboard: { args: { variant, surface: 'dashboard' } },
    dashboardOnAPhone: { args: { variant, surface: 'dashboard' }, globals: ON_A_PHONE },
    yearNotHeld: { args: { variant, surface: 'notFound', year: '2024' } },
    badAddress: { args: { variant, surface: 'notFound', year: undefined } },
  }) satisfies Record<string, Story>;
