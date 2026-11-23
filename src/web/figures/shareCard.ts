import type { RunCapabilities } from '~/shared/capabilities';
import { type EndCard, type EndCardSources, endCard } from '../index/game/end/endCard';
import { type StorySources, storyFigures } from '../index/storyFigures';
import { storyYear } from '../index/storyYear';

export interface ShareCardSources {
  userInfo: { username: string; joinedAt?: string };
  capabilities: Pick<RunCapabilities, 'diffStats'>;
  story: Omit<StorySources, 'username' | 'joinedAt' | 'instanceUrl'>;
}

export interface ShareCardFigures {
  year: string;
  card: EndCard;
}

export const shareCardOf = (sources: EndCardSources, username: string, year: string): ShareCardFigures => ({
  year,
  card: endCard(sources, username, year),
});

export const shareCardFigures = (
  { userInfo, capabilities, story }: ShareCardSources,
  year: string,
  instanceUrl: string,
): ShareCardFigures => {
  const sources = { ...story, username: userInfo.username, joinedAt: userInfo.joinedAt, instanceUrl };
  return shareCardOf(storyFigures(storyYear(sources, year, capabilities)), userInfo.username, year);
};
