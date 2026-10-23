import { type ArchetypeKey, readArchetype } from '../archetype';
import type { StoryFigures } from '../storyFigures';
import { type FrameCopyText, plural } from './frameCopy';
import { formatFigure } from './frameFigure';
import { shortLength } from './personalBestsFrame';
import type { YourMarkSources } from './yourMarkStage';

export const YOUR_CARD_EYEBROW = 'YOUR IMPRINT';

export const yourCardCopy = (): FrameCopyText => ({
  headline: 'This is the shape of your year.',
  body: [['Share some of your light with the people who helped make it.']],
});

export type YourCardSources = YourMarkSources &
  Pick<
    StoryFigures,
    'totalMergedMRs' | 'uniqueCollaborators' | 'longestStreak' | 'longestOpen' | 'fastestMergeHours' | 'joinedAt'
  >;

export type CardStatId = 'merged' | 'reviews' | 'people' | 'streak' | 'haul' | 'fastest';

export interface CardStat {
  id: CardStatId;
  value: string;
  unit?: string;
  label: string;
}

export const CARD_STATS = 3;

const TAGLINES: Record<ArchetypeKey, string> = {
  guardian: 'Pipeline whisperer',
  mentor: 'Review lighthouse',
  engine: 'Merge machine',
  pioneer: 'Long-haul finisher',
  refactorer: 'Diff trimmer',
  artisan: 'Detail hunter',
};

const HOURS_PER_DAY = 24;

const length = (id: CardStatId, label: string, hours: number): CardStat => {
  const { figure, unit, under } = shortLength(hours);
  return { id, value: under ? '<1' : formatFigure(figure), unit, label };
};

export const cardStats = (sources: YourCardSources): CardStat[] => {
  const { totalMergedMRs, totalReviewedMRs, uniqueCollaborators, longestStreak, longestOpen, fastestMergeHours } =
    sources;
  const stats: CardStat[] = [
    { id: 'merged', value: formatFigure(totalMergedMRs), label: plural(totalMergedMRs, 'merge request') },
    { id: 'reviews', value: formatFigure(totalReviewedMRs), label: plural(totalReviewedMRs, 'review') },
    {
      id: 'people',
      value: formatFigure(uniqueCollaborators),
      label: `${plural(uniqueCollaborators, 'person', 'people')} you built with`,
    },
  ];
  if (longestStreak) stats.push(length('streak', 'longest streak', longestStreak.days * HOURS_PER_DAY));
  if (longestOpen) stats.push(length('haul', 'longest haul', longestOpen.days * HOURS_PER_DAY));
  if (fastestMergeHours !== null) stats.push(length('fastest', 'fastest merge', fastestMergeHours));
  return stats;
};

export interface CardFace {
  handle: string;
  role?: string;
  tagline?: string;
  stats: CardStat[];
  since?: string;
}

const sinceOf = (joinedAt: string | null): string | undefined => {
  if (!joinedAt) return undefined;
  const joined = new Date(joinedAt);
  if (Number.isNaN(joined.getTime())) return undefined;
  return `since ${joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`;
};

export const cardFace = (sources: YourCardSources, username: string, picked?: readonly CardStatId[]): CardFace => {
  const found = readArchetype(sources);
  const since = sinceOf(sources.joinedAt);
  const offered = cardStats(sources);
  return {
    handle: `@${username}`,
    ...(found ? { role: found.title, tagline: TAGLINES[found.key] } : {}),
    stats: picked ? offered.filter(({ id }) => picked.includes(id)) : offered.slice(0, CARD_STATS),
    ...(since ? { since } : {}),
  };
};
