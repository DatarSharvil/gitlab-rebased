import { formatDay, MONTH_ABBREVIATIONS } from '../components/months';
import type { CardFact, EndCard } from './game/end/endCard';
import { inWords, ordinalInWords } from './phrases';
import type { StoryFigures } from './storyFigures';
import type { StoryContext } from './storyLevels';

export interface PrivateYearFacts {
  joined: { on: string; month: string; year: string };
  yearOnGitLab: { number: number; word: string; ordinal: string };
  award: string | null;
}

export const privateYearFacts = (
  { achievements }: Pick<StoryFigures, 'achievements'>,
  { reader, gitlabYear }: Pick<StoryContext, 'reader' | 'gitlabYear'>,
): PrivateYearFacts => {
  const joined = new Date(reader.joinedAt);
  const year = joined.getUTCFullYear();
  const number = Math.max(1, Number(gitlabYear) - year + 1);
  return {
    joined: {
      on: formatDay(reader.joinedAt),
      month: `${MONTH_ABBREVIATIONS[joined.getUTCMonth()]} ${year}`,
      year: String(year),
    },
    yearOnGitLab: { number, word: inWords(number), ordinal: ordinalInWords(number) },
    award: achievements[0]?.name ?? null,
  };
};

export const cardFactsOf = ({ joined, yearOnGitLab, award }: PrivateYearFacts): CardFact[] => [
  { label: 'joined', value: joined.month, said: `joined ${joined.month}` },
  { label: 'on gitlab', value: `Year ${yearOnGitLab.word}`, said: `year ${yearOnGitLab.word} on GitLab` },
  award
    ? { label: 'awarded', value: award, said: `awarded ${award}` }
    : { label: 'this year’s work', value: 'Private', said: 'this year’s work in private projects' },
];

export const privateYearCard = (card: EndCard, facts: PrivateYearFacts): EndCard => ({
  ...card,
  tag: `Year ${facts.yearOnGitLab.word} on GitLab`,
  since: `since ${facts.joined.month}`,
  facts: cardFactsOf(facts),
});

export const FORK_LINE = {
  before: 'Rebased reads public work only. Run it in your own fork with ',
  setting: 'GITLAB_PRIVATE_WORK=true',
  after: ', and your private work counts too.',
  link: 'How to run your own',
  href: 'https://gitlab.com/gitlab-org/gitlab-rebased/-/blob/main/doc/Fork.md',
} as const;
