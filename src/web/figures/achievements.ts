import { onGitLabCom } from '~/shared/gitlabCom';
import { byTheEndOf, withinTheYear } from '~/shared/years';
import { type AwardBuckets, itemised, population, withheld } from '../projections/population';

export interface PublicAward {
  createdAt: string;
  name: string;
  description: string | null;
  avatarUrl: string | null;
  groupFullPath: string;
}

export type AwardSources = AwardBuckets<PublicAward, { createdAt: string }>;

export interface Achievement {
  name: string;
  description: string | null;
  avatarUrl: string | null;
  groupFullPath: string;
  awardedAt: string;
  count: number;
}

export interface ContributorLevel {
  level: number;
  awardedAt: string;
}

const JOURNEY_GROUP = 'gitlab-org/achievements';

export const TOP_CONTRIBUTOR_LEVEL = 5;

const CONTRIBUTOR_LEVELS = Array.from({ length: TOP_CONTRIBUTOR_LEVEL }, (_, index) => index + 1);

const contributorLevelNamed = (level: number) => `Level ${level} Contributor`;

const JOURNEY_TAGS = [
  'Notable Contributor',
  'Hackathon First Place',
  'Hackathon Second Place',
  'Hackathon Third Place',
] as const;

export type JourneyTag = (typeof JOURNEY_TAGS)[number];

const JOURNEY: readonly string[] = [...CONTRIBUTOR_LEVELS.map(contributorLevelNamed), ...JOURNEY_TAGS];

export type JourneyAward = Pick<PublicAward, 'createdAt' | 'name' | 'groupFullPath'>;

export const inTheJourney = (
  { name, groupFullPath }: { name: string; groupFullPath: string },
  instanceUrl: string | undefined,
): boolean => onGitLabCom(instanceUrl) && groupFullPath === JOURNEY_GROUP && JOURNEY.includes(name);

interface Dated {
  createdAt: string;
}

const latestFirst = <Award extends Dated>(awards: readonly Award[]): Award[] =>
  [...awards].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

export const awardsOfTheYear = <Public extends Dated, Private extends Dated>(
  { publicAwards, privateAwards }: AwardBuckets<Public, Private>,
  year: string | number,
): AwardBuckets<Public, Private> => {
  const inTheYear = ({ createdAt }: Dated) => withinTheYear(createdAt, Number(year));

  return { publicAwards: publicAwards.filter(inTheYear), privateAwards: privateAwards.filter(inTheYear) };
};

export const achievementsOf = (awards: readonly PublicAward[]): Achievement[] => {
  const achievements = new Map<string, Achievement>();
  for (const { createdAt, name, description, avatarUrl, groupFullPath } of latestFirst(awards)) {
    const key = JSON.stringify([groupFullPath, name]);
    const achievement = achievements.get(key);
    if (achievement) achievement.count += 1;
    else achievements.set(key, { name, description, avatarUrl, groupFullPath, awardedAt: createdAt, count: 1 });
  }
  return [...achievements.values()];
};

export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;

const LEGENDARY = RARITIES.length - 1;

export const contributorLevelRarity = (level: number): number => Math.min(level - 1, LEGENDARY);

const TAG_RARITIES: Record<JourneyTag, number> = {
  'Notable Contributor': LEGENDARY,
  'Hackathon First Place': LEGENDARY,
  'Hackathon Second Place': LEGENDARY - 1,
  'Hackathon Third Place': LEGENDARY - 1,
};

const contributorLevelOf = (name: string): number | undefined =>
  CONTRIBUTOR_LEVELS.find((level) => contributorLevelNamed(level) === name);

export interface AchievementCount {
  name: string;
  count: number;
  rarity: number | null;
  contributorLevel: boolean;
}

const journeyStanding = (
  award: Pick<JourneyAward, 'name' | 'groupFullPath'>,
  instanceUrl: string | undefined,
): Pick<AchievementCount, 'rarity' | 'contributorLevel'> => {
  if (!inTheJourney(award, instanceUrl)) return { rarity: null, contributorLevel: false };
  const level = contributorLevelOf(award.name);
  if (level !== undefined) return { rarity: contributorLevelRarity(level), contributorLevel: true };
  return { rarity: TAG_RARITIES[award.name as JourneyTag] ?? null, contributorLevel: false };
};

export const achievementCounts = (
  awards: readonly JourneyAward[],
  instanceUrl: string | undefined,
): AchievementCount[] => {
  const counts = new Map<string, AchievementCount>();
  for (const award of latestFirst(awards)) {
    const key = JSON.stringify([award.groupFullPath, award.name]);
    const achievement = counts.get(key);
    if (achievement) achievement.count += 1;
    else counts.set(key, { name: award.name, count: 1, ...journeyStanding(award, instanceUrl) });
  }
  return [...counts.values()];
};

export const journeyTagOf = (
  awards: readonly JourneyAward[],
  instanceUrl: string | undefined,
): JourneyTag | undefined =>
  JOURNEY_TAGS.find((tag) => awards.some((award) => award.name === tag && inTheJourney(award, instanceUrl)));

export const contributorLevelHeld = (
  awards: readonly JourneyAward[],
  year: string | number,
  instanceUrl: string | undefined,
): ContributorLevel | undefined => {
  const [held] = latestFirst(awards)
    .filter((award) => inTheJourney(award, instanceUrl) && byTheEndOf(award.createdAt, Number(year)))
    .flatMap(({ name, createdAt }) => {
      const level = contributorLevelOf(name);
      return level === undefined ? [] : [{ level, awardedAt: createdAt }];
    })
    .sort((a, b) => b.level - a.level);
  return held;
};

export const achievementFigures = (awards: AwardSources, year: string | number, instanceUrl: string) => {
  const ofTheYear = awardsOfTheYear(awards, year);

  return {
    total: population(ofTheYear).length,
    privateCount: withheld(ofTheYear),
    achievements: achievementsOf(itemised(ofTheYear)),
    contributorLevel: contributorLevelHeld(itemised(awards), year, instanceUrl),
  };
};
