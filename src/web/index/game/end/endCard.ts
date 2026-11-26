// Ported from kit 2026-11-08: the card's record, its tag, serial and three numbers (game.js 1252-1257).
import { formatFigure } from '../../../components/figureFormat';
import { MONTH_ABBREVIATIONS, peakOf } from '../../../components/months';
import type { JourneyTag } from '../../../figures/achievements';
import type { Archetype, ArchetypeKey } from '../../archetype';
import type { PlayedRoute } from '../../runPlan';
import type { StoryFigures } from '../../storyFigures';
import { type ArchetypeLook, lookOf } from './archetypeLooks';

export type EndCardSources = Pick<
  StoryFigures,
  | 'monthlyMerges'
  | 'totalMergedMRs'
  | 'totalReviewedMRs'
  | 'uniqueCollaborators'
  | 'contributions'
  | 'activeDays'
  | 'projectMerges'
  | 'longestStreak'
  | 'firstMergedOn'
  | 'duoReviewedMRs'
  | 'contributorJourneyTag'
  | 'contributorLevelAwarded'
  | 'contributionsBy'
  | 'monthlyContributions'
  | 'projectContributions'
>;

export const STAT_KEYS = [
  'mrs',
  'reviews',
  'people',
  'contrib',
  'days',
  'projects',
  'comments',
  'approvals',
  'issues',
  'contributorLevel',
] as const;

export type StatKey = (typeof STAT_KEYS)[number];

const STAT_LABELS: Record<StatKey, string> = {
  mrs: 'merge requests',
  reviews: 'reviews',
  people: 'people you built with',
  contrib: 'contributions',
  days: 'active days',
  projects: 'projects',
  comments: 'comments',
  approvals: 'approvals',
  issues: 'issues opened',
  contributorLevel: 'contributor level',
};

const WITH_PEOPLE: Record<PlayedRoute, string> = { code: 'built', collaboration: 'worked' };

export const labelsOf = (
  { readOn }: Pick<EndCard, 'readOn'>,
  who: 'you' | 'I' | 'they' = 'you',
): Record<StatKey, string> => ({ ...STAT_LABELS, people: `people ${who} ${WITH_PEOPLE[readOn]} with` });

export const statPhrase = (key: StatKey, value: number, label = STAT_LABELS[key]) =>
  key === 'contributorLevel' ? `${label} ${formatFigure(value)}` : `${formatFigure(value)} ${label}`;

export type Stats = Record<Exclude<StatKey, 'contributorLevel'>, number> & { contributorLevel?: number };

export const pickedStats = (card: EndCard, picks: readonly StatKey[]) =>
  picks.flatMap((key) => {
    const value = card.stats[key];
    return value === undefined ? [] : [{ key, value }];
  });

const PICK_ORDER: Record<PlayedRoute, readonly StatKey[]> = {
  code: [
    'mrs',
    'reviews',
    'people',
    'contrib',
    'days',
    'projects',
    'comments',
    'approvals',
    'issues',
    'contributorLevel',
  ],
  collaboration: [
    'comments',
    'approvals',
    'people',
    'contrib',
    'issues',
    'days',
    'projects',
    'mrs',
    'reviews',
    'contributorLevel',
  ],
};

export const firstPicks = (card: EndCard, readOn: PlayedRoute): StatKey[] =>
  PICK_ORDER[readOn].filter((key) => (card.stats[key] ?? 0) > 0).slice(0, 3);

export interface CardFact {
  label: string;
  value: string;
  said: string;
}

export interface EndCard {
  readOn: PlayedRoute;
  year: string;
  handle: string;
  archetype: ArchetypeKey;
  look: ArchetypeLook;
  role: string;
  tag: string;
  serial: string;
  since: string;
  stats: Stats;
  facts?: readonly CardFact[];
  monthly: { of: 'merges' | 'contributions'; counts: number[] } | null;
  changes: number;
  sample: boolean;
}

const short = (month: number) => MONTH_ABBREVIATIONS[month] ?? '';

export const serialOf = (handle: string) => {
  let h = 0;
  for (const c of handle) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return String((h % 9000) + 1000).padStart(4, '0');
};

const JOURNEY_TAG_TEXT: Record<JourneyTag, string> = {
  'Notable Contributor': 'Notable Contributor',
  'Hackathon First Place': 'Hackathon 1st place',
  'Hackathon Second Place': 'Hackathon 2nd place',
  'Hackathon Third Place': 'Hackathon 3rd place',
};

const surgeOf = (monthly: readonly number[], total: number): [boolean, string] => {
  const peak = peakOf(monthly);
  return [!!peak && total > 0 && peak.merged >= total * 0.35, `${short(peak?.month ?? -1)} surge`];
};

const codeTags = (sources: EndCardSources): [boolean, string][] => [
  surgeOf(sources.monthlyMerges, sources.totalMergedMRs),
  [sources.projectMerges.length >= 6, 'Wide ranger'],
  [sources.totalReviewedMRs > 0 && sources.totalReviewedMRs >= sources.totalMergedMRs * 1.5, 'Quiet hand'],
];

const collaborationTags = ({ contributionsBy: by, ...sources }: EndCardSources): [boolean, string][] => {
  const approved = by.approved ?? 0;
  return [
    surgeOf(
      sources.monthlyContributions,
      sources.monthlyContributions.reduce((sum, count) => sum + count, 0),
    ),
    [sources.projectContributions.length >= 6, 'Wide ranger'],
    [approved > 0 && approved >= ((by.issueOpened ?? 0) + (by.mergeRequestOpened ?? 0)) * 1.5, 'Trusted approver'],
  ];
};

const TAGS: Record<PlayedRoute, { earned: (sources: EndCardSources) => [boolean, string][]; otherwise: string }> = {
  code: { earned: codeTags, otherwise: 'Long-haul finisher' },
  collaboration: { earned: collaborationTags, otherwise: 'Steady hand' },
};

const tagOf = (sources: EndCardSources, readOn: PlayedRoute) => {
  if (sources.contributorJourneyTag) return JOURNEY_TAG_TEXT[sources.contributorJourneyTag];
  const { earned, otherwise } = TAGS[readOn];
  const tags: [boolean, string][] = [[(sources.longestStreak?.days ?? 0) >= 14, 'Streak keeper'], ...earned(sources)];
  return tags.find(([holds]) => holds)?.[1] ?? otherwise;
};

const sinceOf = ({ firstMergedOn, activeDays }: EndCardSources) => {
  const days = activeDays > 0 ? [`${formatFigure(activeDays)} active days`] : [];
  if (!firstMergedOn) return days.join('');
  const [, month, day] = firstMergedOn.split('-').map(Number);
  return [`since ${short((month ?? 1) - 1)} ${day}`, ...days].join(' · ');
};

const monthlyOf = (sources: EndCardSources, readOn: PlayedRoute): EndCard['monthly'] => {
  const merges: NonNullable<EndCard['monthly']> = { of: 'merges', counts: [...sources.monthlyMerges] };
  const contributions: NonNullable<EndCard['monthly']> = {
    of: 'contributions',
    counts: [...sources.monthlyContributions],
  };
  const series = readOn === 'collaboration' ? [contributions, merges] : [merges, contributions];
  return series.find(({ counts }) => counts.some((count) => count > 0)) ?? null;
};

export const endCard = (
  sources: EndCardSources,
  { key }: Archetype,
  username: string,
  year: string,
  readOn: PlayedRoute,
): EndCard => {
  const handle = `@${username}`;
  const contributorLevel = sources.contributorLevelAwarded;
  const { commented = 0, approved = 0, issueOpened = 0 } = sources.contributionsBy;
  return {
    readOn,
    year,
    handle,
    archetype: key,
    look: lookOf(key),
    role: lookOf(key).role,
    tag: tagOf(sources, readOn),
    serial: serialOf(handle),
    since: sinceOf(sources),
    stats: {
      mrs: sources.totalMergedMRs,
      reviews: sources.totalReviewedMRs,
      people: sources.uniqueCollaborators,
      contrib: sources.contributions,
      days: sources.activeDays,
      projects: (readOn === 'collaboration' ? sources.projectContributions : sources.projectMerges).length,
      comments: commented,
      approvals: approved,
      issues: issueOpened,
      ...(contributorLevel === null ? {} : { contributorLevel }),
    },
    monthly: monthlyOf(sources, readOn),
    changes: sources.totalMergedMRs + sources.totalReviewedMRs,
    sample: false,
  };
};

const SAMPLE_STATS: Stats = {
  mrs: 71,
  reviews: 143,
  people: 33,
  contrib: 612,
  days: 160,
  projects: 9,
  comments: 286,
  approvals: 64,
  issues: 18,
  contributorLevel: 3,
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
        facts: undefined,
        sample: true,
      };

export const togglePick = (picks: readonly StatKey[], key: StatKey): StatKey[] => {
  if (!picks.includes(key)) return [...picks, key].slice(-3);
  return picks.length > 1 ? picks.filter((pick) => pick !== key) : [...picks];
};
