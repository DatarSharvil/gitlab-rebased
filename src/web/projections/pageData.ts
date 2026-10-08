import { codeData } from './codeSources';
import { impactData } from './impactSources';
import { overviewData } from './insightSources';
import { socialData } from './socialSources';
import { statsData } from './statsSources';
import { storyData } from './storySources';

export const PAGE_DATA = {
  '': storyData,
  overview: overviewData,
  stats: statsData,
  social: socialData,
  code: codeData,
  impact: impactData,
} as const;

export type PagePath = keyof typeof PAGE_DATA;

export type PageData = ReturnType<(typeof PAGE_DATA)[PagePath]>;
