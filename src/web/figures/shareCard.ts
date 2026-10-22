import type { RunCapabilities } from '~/shared/capabilities';
import { codePersonality } from '../index/codePersonality';
import { type StorySources, storyFigures } from '../index/storyFigures';
import { streakFigures } from './activity';

export interface ShareCardSources {
  userInfo: { username: string };
  capabilities: Pick<RunCapabilities, 'diffStats'>;
  story: Omit<StorySources, 'username'>;
}

export interface ShareCardFigures {
  username: string;
  year: string;
  archetype: string | null;
  mergeRequests: number;
  reviews: number;
  comments: number;
  longestStreakDays: number;
  averageMergeHours: number | null;
}

export const shareCardFigures = (
  { userInfo, capabilities, story }: ShareCardSources,
  year: string,
): ShareCardFigures => {
  const sources = { ...story, username: userInfo.username };
  const figures = storyFigures(sources, year);

  return {
    username: userInfo.username,
    year,
    archetype: capabilities.diffStats ? codePersonality(figures).title : null,
    mergeRequests: figures.totalAuthoredMRs,
    reviews: figures.totalReviewedMRs,
    comments: figures.totalComments,
    longestStreakDays: streakFigures(sources, year, new Date()).longest.days,
    averageMergeHours: figures.totalMergedMRs > 0 ? figures.averageMRCycleTime : null,
  };
};
