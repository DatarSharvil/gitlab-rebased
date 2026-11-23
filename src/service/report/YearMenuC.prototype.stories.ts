import type { Meta } from '@storybook/vue3-vite';
import YearMenuPrototype from './YearMenu.prototype.vue';
import { sharedMeta, storiesFor } from './YearMenu.prototype';

export default {
  ...sharedMeta,
  title: 'Prototypes/Year menu/C Pill beside the bar',
} satisfies Meta<typeof YearMenuPrototype>;

const stories = storiesFor('C');

export const Journey = stories.journey;
export const TwoYears = stories.twoYears;
export const OneYear = stories.oneYear;
export const ThreeYears = stories.threeYears;
export const Dashboard = stories.dashboard;
export const YearNotHeld = stories.yearNotHeld;
export const BadAddress = stories.badAddress;
