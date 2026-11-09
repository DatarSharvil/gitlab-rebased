// Ported from kit 2026-11-08: the card's record, its tag, serial and three numbers (game.js 1252-1257).
import { type ArchetypeFigures, type ArchetypeKey, archetype } from '../../archetype';
import type { StoryFigures } from '../../storyFigures';
import { type ArchetypeLook, lookOf } from './cardPanel';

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
  look: ArchetypeLook;
  role: string;
  tag: string;
  serial: string;
  since: string;
  stats: Record<StatKey, number>;
  monthly: number[];
  changes: number;
  sample: boolean;
}

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const short = (month: number) => MONTHS[month]?.slice(0, 3) ?? '';

export const serialOf = (handle: string) => {
  let h = 0;
  for (const c of handle) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return String((h % 9000) + 1000).padStart(4, '0');
};

export const peakOf = (monthly: readonly number[]) => {
  const peak = Math.max(0, ...monthly);
  return { peak, month: monthly.indexOf(peak) };
};

const tagOf = (sources: EndCardSources) => {
  const mrs = sources.totalMergedMRs;
  const { peak, month } = peakOf(sources.monthlyMerges);
  const tags: [boolean, string][] = [
    [(sources.longestStreak?.days ?? 0) >= 14, 'Streak keeper'],
    [mrs > 0 && peak >= mrs * 0.35, `${short(month)} surge`],
    [sources.projectMerges.length >= 6, 'Wide ranger'],
    [sources.totalReviewedMRs >= mrs * 1.5, 'Quiet hand'],
  ];
  return tags.find(([holds]) => holds)?.[1] ?? 'Long-haul finisher';
};

const sinceOf = ({ firstMergedOn, activeDays }: EndCardSources) => {
  const days = `${activeDays.toLocaleString('en-US')} active days`;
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
    look: lookOf(found?.key ?? 'guardian'),
    role: found ? lookOf(found.key).role : 'Builder',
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
    `The ${card.role}`,
    ...picks.map((key) => `${card.stats[key].toLocaleString('en-US')} ${STAT_LABELS[key]}`),
  ].join(' · ');

export const togglePick = (picks: readonly StatKey[], key: StatKey): StatKey[] => {
  if (!picks.includes(key)) return [...picks, key].slice(-3);
  return picks.length > 1 ? picks.filter((pick) => pick !== key) : [...picks];
};
