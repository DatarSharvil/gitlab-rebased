import { dashboardData } from './dashboardSources';
import { dataData } from './dataSources';
import { storyData } from './storySources';

export const PAGE_DATA = {
  '': storyData,
  dashboard: dashboardData,
  data: dataData,
} as const;

export type PagePath = keyof typeof PAGE_DATA;

export type PageData = ReturnType<(typeof PAGE_DATA)[PagePath]>;
