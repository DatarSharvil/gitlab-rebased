import type { RunCapabilities } from '~/shared/capabilities';
import { type RoadCard, roadCard, type YourCardSources } from '../index/frames/yourCardFrame';
import { type StorySources, storyFigures } from '../index/storyFigures';
import { storyYear } from '../index/storyYear';

export interface ShareCardSources {
  userInfo: { username: string; joinedAt?: string };
  capabilities: Pick<RunCapabilities, 'diffStats'>;
  story: Omit<StorySources, 'username' | 'joinedAt'>;
}

export interface ShareCardFigures {
  year: string;
  card: RoadCard;
}

export const shareCardOf = (sources: YourCardSources, username: string, year: string): ShareCardFigures => ({
  year,
  card: roadCard(sources, username, year),
});

export const shareCardFigures = (
  { userInfo, capabilities, story }: ShareCardSources,
  year: string,
): ShareCardFigures => {
  const sources = { ...story, username: userInfo.username, joinedAt: userInfo.joinedAt };
  return shareCardOf(storyFigures(storyYear(sources, year, capabilities)), userInfo.username, year);
};
