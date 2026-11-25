// PROTOTYPE, not for merging: a private year from Boot to the card. Storybook: Prototype/Private year.
import type { z } from 'zod';
import type { userInfoSchema } from '~/cli/user_info/user_schema';
import { MONTH_ABBREVIATIONS, MONTHS } from '../components/months';
import { ON_GITLAB_COM } from '../figures/achievementFixtures';
import { FIXTURE_YEAR, READ_ON } from './figureFixtures';
import { bootCopy } from './levelCopy';
import { framesOf } from './levelObjects';
import { inWords } from './phrases';
import { type StoryFigures, type StorySources, storyFigures } from './storyFigures';
import { type StoryContext, type StoryLevel, storyLevels } from './storyLevels';
import { storyYear } from './storyYear';

type UserInfo = z.infer<typeof userInfoSchema>;

const AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%236e49cb'/%3E%3Ccircle cx='32' cy='26' r='12' fill='%23fff'/%3E%3Crect x='14' y='42' width='36' height='22' rx='11' fill='%23fff'/%3E%3C/svg%3E";

const AWARD = { name: 'Team spirit', groupFullPath: 'acme/recognition', createdAt: '2026-06-11T09:00:00Z' };

export const PRIVATE_READER: UserInfo = {
  id: '120',
  username: 'elif.demir',
  name: 'Elif Demir',
  avatarUrl: AVATAR,
  webUrl: 'https://gitlab.example/elif.demir',
  joinedAt: '2025-04-14T09:30:00Z',
  bio: '',
};

export const PRIVATE_SOURCES: Omit<StorySources, 'username' | 'joinedAt'> = {
  authoredMergeRequests: { publicMergeRequests: [], privateMergeRequests: [] },
  reviewedMergeRequests: { publicMergeRequests: [], privateMergeRequests: [] },
  issues: { publicIssues: [], privateIssues: [] },
  epics: { publicEpics: [], privateEpics: [] },
  contributions: { publicContributions: [], privateContributions: [] },
  awards: { publicAwards: [AWARD], privateAwards: [] },
  instanceUrl: ON_GITLAB_COM,
};

export const PRIVATE_FIGURES: StoryFigures = storyFigures(
  storyYear(
    { ...PRIVATE_SOURCES, username: PRIVATE_READER.username, joinedAt: PRIVATE_READER.joinedAt },
    FIXTURE_YEAR,
    { diffStats: true },
    READ_ON,
  ),
);

export const PRIVATE_CONTEXT: StoryContext = { reader: PRIVATE_READER, gitlabYear: FIXTURE_YEAR };

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

export interface PrivateFacts {
  joinedOn: string;
  joinedMonth: string;
  joinedShort: string;
  joinedYear: string;
  yearNumber: number;
  yearWord: string;
  ordinal: string;
  monthsOnGitLab: number;
  award: { name: string; month: string; on: string; group: string };
}

const monthDay = (iso: string) => {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  return { year: year ?? 0, month: (month ?? 1) - 1, day: day ?? 1 };
};

export const factsOf = (reader: UserInfo = PRIVATE_READER, year = FIXTURE_YEAR): PrivateFacts => {
  const joined = monthDay(reader.joinedAt ?? `${year}-01-01`);
  const awarded = monthDay(AWARD.createdAt);
  const yearNumber = Number(year) - joined.year + 1;
  return {
    joinedOn: `${MONTH_ABBREVIATIONS[joined.month]} ${joined.day}, ${joined.year}`,
    joinedMonth: `${MONTHS[joined.month]} ${joined.year}`,
    joinedShort: `${MONTH_ABBREVIATIONS[joined.month]} ${joined.year}`,
    joinedYear: String(joined.year),
    yearNumber,
    yearWord: inWords(yearNumber),
    ordinal: ORDINALS[yearNumber - 1] ?? `${yearNumber}th`,
    monthsOnGitLab: (Number(year) - joined.year) * 12 + (12 - joined.month),
    award: {
      name: AWARD.name,
      month: MONTHS[awarded.month] ?? '',
      on: `${MONTH_ABBREVIATIONS[awarded.month]} ${awarded.day}, ${awarded.year}`,
      group: AWARD.groupFullPath,
    },
  };
};

export const PRIVATE_FACTS = factsOf();

export const LEVEL_TAKES = ['day-one', 'workshop', 'camp'] as const;
export type LevelTake = (typeof LEVEL_TAKES)[number];

export const LEVEL_TAKE_NAMES: Record<LevelTake, string> = {
  'day-one': 'A · Day one: the date you joined, carved in a stone',
  workshop: 'B · The workshop: the award lights the reactor',
  camp: 'C · Camp: a block for every month on GitLab',
};

const hud = (number: number) => ({ number, total: 3 });

const timeLevel = (take: LevelTake, facts: PrivateFacts, year: string): StoryLevel => {
  const { award } = facts;
  if (take === 'day-one')
    return {
      id: 'first-commit',
      name: 'Day one',
      objective: 'Find where you started',
      code: 'USR/JOIN',
      stone: facts.joinedYear,
      hud: hud(2),
      copy: {
        arrival: {
          headline: ['You joined GitLab on ', { figure: facts.joinedOn, key: true }],
          body: [
            [`${year} is your `, { figure: `${facts.ordinal} year` }, ' here.'],
            [`In ${award.month} you were awarded `, { figure: award.name }, '.'],
          ],
        },
        tally: [['joined'], [{ figure: facts.joinedOn }], ['year ', { figure: facts.yearWord }]],
      },
    };
  if (take === 'workshop')
    return {
      id: 'achievements',
      name: `Your ${facts.ordinal} year`,
      objective: 'Light the reactor',
      code: `USR/Y${facts.yearNumber}`,
      hud: hud(2),
      objects: { frames: framesOf(PRIVATE_FIGURES.achievements) },
      place: { workshop: { tier: null } },
      copy: {
        arrival: {
          headline: ['Year ', { figure: facts.yearWord, key: true }, ' on GitLab'],
          body: [[`Here since ${facts.joinedMonth}.`], ['One award came your way this year.']],
        },
        payoff: {
          headline: [{ figure: award.name, key: true }, ' awarded'],
          body: [
            [`In ${award.month}, by ${award.group}.`],
            [`Your ${facts.ordinal} year on GitLab, since ${facts.joinedMonth}.`],
          ],
        },
        tally: [[{ figure: award.name }], ['lit']],
      },
    };
  return {
    id: 'camp',
    name: 'Time here',
    objective: 'Count the months',
    code: `USR/${facts.monthsOnGitLab}M`,
    sign: `GitLab since ${facts.joinedYear}`,
    hud: hud(2),
    objects: { blocks: { per: 1, count: facts.monthsOnGitLab, lit: 12 } },
    copy: {
      arrival: {
        headline: [{ figure: `${facts.monthsOnGitLab} months`, key: true }, ' on GitLab'],
        body: [[`A block for every month since you joined in ${facts.joinedMonth}.`], [`${year}’s twelve light up.`]],
      },
      payoff: {
        headline: [{ figure: 'Twelve', key: true }, ` months, your ${facts.ordinal} year`],
        body: [[`${award.month} brought `, { figure: award.name }, '.'], ['The camp is yours.']],
      },
      tally: [['twelve months lit'], ['year ', { figure: facts.yearWord }]],
    },
  };
};

export const privateRun = (take: LevelTake, facts: PrivateFacts = PRIVATE_FACTS): StoryLevel[] => {
  const built = storyLevels(PRIVATE_FIGURES, PRIVATE_CONTEXT);
  const boot = built.find(({ id }) => id === 'boot');
  const yourClass = built.find(({ id }) => id === 'your-class');
  if (!boot || !yourClass) throw new Error('a private year still runs Boot and Your class');
  const { username } = PRIVATE_READER;
  return [
    { ...boot, hud: hud(1), copy: bootCopy(username, FIXTURE_YEAR, 3) },
    timeLevel(take, facts, FIXTURE_YEAR),
    {
      ...yourClass,
      hud: hud(3),
      copy: {
        arrival: { headline: [], body: [] },
        payoff: {
          headline: ['You’re ', { figure: 'the Artisan', key: true }],
          body: [['An Artisan gives every line a purpose.'], ['The way out is ahead.']],
        },
        tally: [['your card'], ['ready']],
      },
    },
  ];
};

export const CARD_TAKES = ['cells', 'ledger', 'stamps'] as const;
export type CardTake = (typeof CARD_TAKES)[number];

export const CARD_TAKE_NAMES: Record<CardTake, string> = {
  cells: 'A · Cells: three words where the three numbers sit',
  ledger: 'B · Ledger: a smaller emblem over three ruled lines',
  stamps: 'C · Stamps: the three things printed on the art',
};

export const FORK_TAKES = ['body', 'action', 'under-card'] as const;
export type ForkTake = (typeof FORK_TAKES)[number];

export const FORK_TAKE_NAMES: Record<ForkTake, string> = {
  body: 'A · The body: the end screen says it, under the headline',
  action: 'B · An action: a link in the action bar, beside Save image',
  'under-card': 'C · Under the card: a caption the card carries',
};

export const FORK_HREF = 'https://gitlab.com/gitlab-org/gitlab-rebased/-/blob/main/doc/Fork.md';

export interface CardFact {
  label: string;
  value: string;
  stamp: string;
}

export const cardFacts = (facts: PrivateFacts = PRIVATE_FACTS): CardFact[] => [
  { label: 'joined', value: facts.joinedShort, stamp: `joined ${facts.joinedShort}` },
  { label: 'on gitlab', value: `Year ${facts.yearWord}`, stamp: `year ${facts.yearWord}` },
  { label: 'awarded', value: facts.award.name, stamp: `★ ${facts.award.name}` },
];

export interface PrivateEnd {
  facts: PrivateFacts;
  card: CardTake;
  fork: ForkTake;
}
