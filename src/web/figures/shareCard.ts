import type { RunCapabilities } from '~/shared/capabilities';
import type { EndCard, StatKey } from '../index/game/end/endCard';
import { runPlan } from '../index/runPlan';
import { type StoryFigures, type StorySources, storyFigures } from '../index/storyFigures';
import type { StoryContext } from '../index/storyLevels';
import { storyYear } from '../index/storyYear';

export interface ShareCardSources {
  userInfo: StoryContext['reader'];
  capabilities: Pick<RunCapabilities, 'diffStats'>;
  story: Omit<StorySources, 'username' | 'joinedAt' | 'instanceUrl'>;
}

export interface ShareCardFigures {
  year: string;
  card: EndCard;
  picks: readonly StatKey[];
}

export const shareCardOf = (figures: StoryFigures, reader: StoryContext['reader'], year: string): ShareCardFigures => {
  const { card, picks } = runPlan(figures, { reader, gitlabYear: year });
  return { year, card, picks };
};

export const shareCardFigures = (
  { userInfo, capabilities, story }: ShareCardSources,
  year: string,
  instanceUrl: string,
): ShareCardFigures => {
  const sources = { ...story, username: userInfo.username, joinedAt: userInfo.joinedAt, instanceUrl };
  return shareCardOf(storyFigures(storyYear(sources, year, capabilities)), userInfo, year);
};
