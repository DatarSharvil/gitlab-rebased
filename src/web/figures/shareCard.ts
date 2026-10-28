import type { RunCapabilities } from '~/shared/capabilities';
import { type CardArt, cardArt } from '../index/frames/cardScene';
import { type CardFace, type CardStatId, cardFace, type YourCardSources } from '../index/frames/yourCardFrame';
import { imprintCells } from '../index/imprint';
import { type StorySources, storyFigures } from '../index/storyFigures';
import { storyYear } from '../index/storyYear';

export interface ShareCardSources {
  userInfo: { username: string; joinedAt?: string };
  capabilities: Pick<RunCapabilities, 'diffStats'>;
  story: Omit<StorySources, 'username' | 'joinedAt'>;
}

const SHARE_CARD_STATS: readonly CardStatId[] = ['merged', 'reviews', 'streak'];

export interface ShareCardFigures {
  year: string;
  face: CardFace;
  art: CardArt;
}

export const shareCardOf = (sources: YourCardSources, username: string, year: string): ShareCardFigures => ({
  year,
  face: cardFace(sources, username, SHARE_CARD_STATS),
  art: cardArt(sources, imprintCells(sources.totalMergedMRs).count),
});

export const shareCardFigures = (
  { userInfo, capabilities, story }: ShareCardSources,
  year: string,
): ShareCardFigures => {
  const sources = { ...story, username: userInfo.username, joinedAt: userInfo.joinedAt };
  return shareCardOf(storyFigures(storyYear(sources, year, capabilities)), userInfo.username, year);
};
