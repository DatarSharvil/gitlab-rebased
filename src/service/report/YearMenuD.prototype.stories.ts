import type { Meta } from '@storybook/vue3-vite';
import YearMenuPrototype from './YearMenu.prototype.vue';
import { sharedMeta, storiesFor } from './YearMenu.prototype';

export default {
  ...sharedMeta,
  title: 'Prototypes/Year menu/D Chip with years only, Year select on home',
} satisfies Meta<typeof YearMenuPrototype>;

const stories = storiesFor('D');

export const Journey = stories.journey;
export const JourneyOnAPhone = stories.journeyOnAPhone;
export const HomeSignedIn = stories.home;
export const HomeSignedInOnAPhone = stories.homeOnAPhone;
export const OneYear = stories.oneYear;
export const ThreeYearsOnAPhone = stories.threeYearsOnAPhone;
export const Dashboard = stories.dashboard;
export const DashboardOnAPhone = stories.dashboardOnAPhone;
export const YearNotHeld = stories.yearNotHeld;
export const BadAddress = stories.badAddress;
