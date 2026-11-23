import { TOP_CONTRIBUTOR_LEVEL } from '../../../figures/achievements';
import type { StoryFigures } from '../../storyFigures';

export const CONTRIBUTOR_PLATFORM = 'https://contributors.gitlab.com';

export interface NextContributorLevel {
  text: string;
  href: string;
}

export type NextContributorLevelSources = Pick<StoryFigures, 'contributorLevelHeld'>;

const afterTheContributorLevel = ({ contributorLevelHeld: held }: NextContributorLevelSources) => {
  if (held === null) return undefined;
  return held >= TOP_CONTRIBUTOR_LEVEL ? 'Top contributor level reached.' : `Unlock Level ${held + 1} contributor`;
};

const LINES: readonly ((figures: NextContributorLevelSources) => string | undefined)[] = [afterTheContributorLevel];

export const nextContributorLevel = (figures: NextContributorLevelSources): NextContributorLevel | undefined => {
  const text = LINES.map((line) => line(figures)).find((said) => said !== undefined);
  return text === undefined ? undefined : { text, href: CONTRIBUTOR_PLATFORM };
};
