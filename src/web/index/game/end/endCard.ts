// Ported from kit 2026-11-08: the card's record, its tag, serial and three numbers (game.js 1252-1257).
import { formatFigure } from '../../../components/figureFormat';
import { MONTH_ABBREVIATIONS, peakOf } from '../../../components/months';
import { type ArchetypeFigures, type ArchetypeKey, archetype } from '../../archetype';
import type { StoryFigures } from '../../storyFigures';
import { type ArchetypeLook, lookOf, NO_ARCHETYPE } from './archetypeLooks';

export type EndCardSources = ArchetypeFigures &
  Pick<
    StoryFigures,
    | 'monthlyMerges'
    | 'totalMergedMRs'
    | 'uniqueCollaborators'
    | 'contributions'
    | 'activeDays'
    | 'projectMerges'
    | 'longestStreak'
    | 'firstMergedOn'
    | 'duoReviewedMRs'
  >;

export const STAT_KEYS = ['mrs', 'reviews', 'people', 'contrib', 'days', 'projects'] as const;

export type StatKey = (typeof STAT_KEYS)[number];

export const STAT_LABELS: Record<StatKey, string> = {
  mrs: 'merge requests',
  reviews: 'reviews',
  people: 'people you built with',
  contrib: 'contributions',
  days: 'active days',
  projects: 'projects',
};

export const FIRST_PICKS: readonly StatKey[] = ['mrs', 'reviews', 'people'];

export interface EndCard {
  year: string;
  handle: string;
  archetype: ArchetypeKey | null;
  /** The colours the card is drawn in; a year with no archetype takes the dark ground's, and no emblem. */
  look: ArchetypeLook;
  /** Null where the year reads as no archetype: the card then names none, never a stand-in. */
  role: string | null;
  tag: string;
  serial: string;
  since: string;
  stats: Record<StatKey, number>;
  monthly: number[];
  changes: number;
  sample: boolean;
}

const short = (month: number) => MONTH_ABBREVIATIONS[month] ?? '';

export const serialOf = (handle: string) => {
  let h = 0;
  for (const c of handle) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return String((h % 9000) + 1000).padStart(4, '0');
};

const tagOf = (sources: EndCardSources) => {
  const mrs = sources.totalMergedMRs;
  const peak = peakOf(sources.monthlyMerges);
  const tags: [boolean, string][] = [
    [(sources.longestStreak?.days ?? 0) >= 14, 'Streak keeper'],
    [!!peak && mrs > 0 && peak.merged >= mrs * 0.35, `${short(peak?.month ?? -1)} surge`],
    [sources.projectMerges.length >= 6, 'Wide ranger'],
    [sources.totalReviewedMRs >= mrs * 1.5, 'Quiet hand'],
  ];
  return tags.find(([holds]) => holds)?.[1] ?? 'Long-haul finisher';
};

const sinceOf = ({ firstMergedOn, activeDays }: EndCardSources) => {
  const days = `${formatFigure(activeDays)} active days`;
  if (!firstMergedOn) return days;
  const [, month, day] = firstMergedOn.split('-').map(Number);
  return `since ${short((month ?? 1) - 1)} ${day} · ${days}`;
};

export const endCard = (sources: EndCardSources, username: string, year: string): EndCard => {
  const found = archetype(sources);
  const handle = `@${username}`;
  return {
    year,
    handle,
    archetype: found?.key ?? null,
    look: lookOf(found?.key ?? NO_ARCHETYPE),
    role: found ? lookOf(found.key).role : null,
    tag: tagOf(sources),
    serial: serialOf(handle),
    since: sinceOf(sources),
    stats: {
      mrs: sources.totalMergedMRs,
      reviews: sources.totalReviewedMRs,
      people: sources.uniqueCollaborators,
      contrib: sources.contributions,
      days: sources.activeDays,
      projects: sources.projectMerges.length,
    },
    monthly: [...sources.monthlyMerges],
    changes: sources.totalMergedMRs + sources.totalReviewedMRs,
    sample: false,
  };
};

const SAMPLE_STATS: Record<StatKey, number> = {
  mrs: 71,
  reviews: 143,
  people: 33,
  contrib: 612,
  days: 160,
  projects: 9,
};

export const sampleCard = (card: EndCard, key: ArchetypeKey): EndCard =>
  key === card.archetype
    ? card
    : {
        ...card,
        handle: '@username',
        archetype: key,
        look: lookOf(key),
        role: lookOf(key).role,
        tag: 'Diff trimmer',
        serial: '0424',
        since: 'since Mar 2019',
        stats: SAMPLE_STATS,
        sample: true,
      };

export const cardLine = (card: EndCard, picks: readonly StatKey[]) =>
  [
    `Rebased ${card.year}`,
    card.handle,
    ...(card.role ? [`The ${card.role}`] : []),
    ...picks.map((key) => `${formatFigure(card.stats[key])} ${STAT_LABELS[key]}`),
  ].join(' · ');

export const togglePick = (picks: readonly StatKey[], key: StatKey): StatKey[] => {
  if (!picks.includes(key)) return [...picks, key].slice(-3);
  return picks.length > 1 ? picks.filter((pick) => pick !== key) : [...picks];
};
