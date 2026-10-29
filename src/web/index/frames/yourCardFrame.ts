import { type ArchetypeKey, archetype } from '../archetype';
import type { StoryFigures } from '../storyFigures';
import { builderScene, type SceneCrop, type ScenePath, scenePaths } from './builderScene';
import type { YourMarkSources } from './cardScene';
import { MONTHS, peakOf } from './climbFrame';
import { type FrameCopyText, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

export const YOUR_CARD_EYEBROW = 'THE MAIN ROAD';

export const yourCardCopy = (): FrameCopyText => ({
  headline: ['You kept the ', { figure: 'main road', key: true }, ' open.'],
  body: [
    [
      'Thank you for building with GitLab this year. Every change, review and comment keeps the road open for whoever comes next. Keep building.',
    ],
  ],
});

const HOURS_PER_DAY = 24;
const MINUTE = 1 / 60;

const tenths = (value: number): number => (value >= 10 ? Math.round(value) : Math.round(value * 10) / 10);

type Unit = 'minute' | 'hour' | 'day';

const SHORT: Record<Unit, [string, string]> = { minute: ['min', 'min'], hour: ['h', 'h'], day: ['day', 'days'] };

const shortLength = (hours: number): { figure: number; unit: string; under: boolean } => {
  const length = (): { figure: number; unit: Unit; under: boolean } => {
    if (hours < MINUTE) return { figure: 1, unit: 'minute', under: true };
    if (hours < 1) return { figure: Math.round(hours * 60), unit: 'minute', under: false };
    if (hours < HOURS_PER_DAY) return { figure: tenths(hours), unit: 'hour', under: false };
    return { figure: tenths(hours / HOURS_PER_DAY), unit: 'day', under: false };
  };
  const { figure, unit, under } = length();
  return { figure, unit: plural(figure, ...SHORT[unit]), under };
};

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
  const found = archetype(sources);
  const since = sinceOf(sources.joinedAt);
  const offered = cardStats(sources);
  return {
    handle: `@${username}`,
    ...(found ? { role: found.title, tagline: TAGLINES[found.key] } : {}),
    stats: picked ? offered.filter(({ id }) => picked.includes(id)) : offered.slice(0, CARD_STATS),
    ...(since ? { since } : {}),
  };
};

export const CARD_SCENE: SceneCrop = { left: 6, top: 8, width: 98, height: 84 };

const ARCHETYPE_ORDER: readonly ArchetypeKey[] = ['guardian', 'mentor', 'engine', 'pioneer', 'refactorer', 'artisan'];

export interface CardGlyph {
  paths: readonly string[];
  circles?: readonly (readonly [cx: number, cy: number, r: number])[];
}

export const CARD_GLYPHS: Record<ArchetypeKey, CardGlyph> = {
  guardian: { paths: ['M10 3L16 5.4V10C16 13.6 13.2 16 10 17.4C6.8 16 4 13.6 4 10V5.4Z'] },
  mentor: { paths: ['M7 6.5H13V15H7ZM8.5 6.5V4.4H11.5V6.5M10 9V12.5'] },
  engine: {
    paths: [
      'M10 3.2V5.6M10 14.4V16.8M3.2 10H5.6M14.4 10H16.8M5.2 5.2L6.9 6.9M13.1 13.1L14.8 14.8M14.8 5.2L13.1 6.9M6.9 13.1L5.2 14.8',
    ],
    circles: [[10, 10, 3.2]],
  },
  pioneer: { paths: ['M3 6H17V14H3ZM3 10H17M8 6V10M13 10V14'] },
  refactorer: {
    paths: ['M4.5 4.5L15.5 15.5M15.5 4.5L4.5 15.5'],
    circles: [
      [5, 15.5, 1.8],
      [15, 15.5, 1.8],
    ],
  },
  artisan: { paths: ['M4.5 5.5H12.5V9H4.5ZM8.5 9V17M12.5 7.2H16'] },
};

export interface CardKpi {
  figure: string;
  label: string;
}

export interface RoadCardStat {
  value: string;
  label: string;
  said: string;
}

export interface BarcodeBar {
  x: number;
  width: number;
}

export interface RoadCard {
  handle: string;
  archetype: ArchetypeKey | null;
  title?: string;
  kpi?: CardKpi;
  stats: RoadCardStat[];
  scene: ScenePath[];
  edition: string;
  serial: string;
  bars: BarcodeBar[];
  digits: string;
  label: string;
}

export const BARCODE_WIDTH = 96;

const times = (over: number, under: number): string | undefined =>
  under > 0 && over > 0 ? `${(over / under).toFixed(1)}×` : undefined;

const kpiOf = (key: ArchetypeKey, sources: YourCardSources): CardKpi | undefined => {
  const { totalAuthoredMRs: authored, totalReviewedMRs: reviewed } = sources;
  const added = sources.totalLinesAdded ?? 0;
  const deleted = sources.totalLinesDeleted ?? 0;
  const touched = added + deleted;
  const kpis: Record<ArchetypeKey, [string | undefined, string]> = {
    guardian: [times(reviewed, authored), 'reviews per change'],
    mentor: [times(reviewed, authored), 'reviews per change'],
    engine: [authored > 0 ? String(Math.round(authored / 12)) : undefined, 'changes a month'],
    pioneer: [times(added, deleted), 'added vs removed'],
    refactorer: [times(deleted, added), 'removed vs added'],
    artisan: [touched > 0 ? `${Math.round((deleted / touched) * 100)}%` : undefined, 'of code cleared'],
  };
  const [figure, label] = kpis[key];
  return figure ? { figure, label } : undefined;
};

const roadCardStats = ({
  totalMergedMRs,
  totalReviewedMRs,
  monthlyMerges,
  longestStreak,
}: YourCardSources): RoadCardStat[] => {
  const peak = peakOf(monthlyMerges);
  const shipped = formatFigure(totalMergedMRs);
  const reviewed = formatFigure(totalReviewedMRs);
  return [
    { value: shipped, label: 'shipped', said: `${shipped} shipped` },
    { value: reviewed, label: 'reviewed', said: `${reviewed} reviewed` },
    ...(peak
      ? [{ value: MONTHS[peak.month].slice(0, 3), label: 'peak month', said: `peak month ${MONTHS[peak.month]}` }]
      : []),
    ...(longestStreak && longestStreak.days > 0
      ? [{ value: `${longestStreak.days}d`, label: 'day streak', said: `${longestStreak.days}-day streak` }]
      : []),
  ];
};

export const barcodeBars = (seed: number): BarcodeBar[] => {
  let state = seed >>> 0;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const bars: BarcodeBar[] = [];
  for (let x = 0; x < BARCODE_WIDTH; ) {
    const width = 1 + Math.floor(next() * 3.2);
    bars.push({ x, width });
    x += width + 1 + Math.floor(next() * 2.2);
  }
  return bars;
};

const padded = (value: number) => String(value % 10000).padStart(4, '0');

const spokenLabel = (handle: string, title: string | undefined, kpi: CardKpi | undefined, stats: RoadCardStat[]) =>
  [
    [handle, title].filter(Boolean).join(', '),
    [kpi && `${kpi.figure} ${kpi.label}`, ...stats.map(({ said }) => said)].filter(Boolean).join(', '),
  ]
    .filter(Boolean)
    .join('. ');

export const roadCard = (sources: YourCardSources, username: string, year: string): RoadCard => {
  const found = archetype(sources);
  const handle = `@${username}`;
  const kpi = found ? kpiOf(found.key, sources) : undefined;
  const stats = roadCardStats(sources);
  const yy = year.slice(-2);
  const { totalMergedMRs: merged, totalReviewedMRs: reviewed } = sources;
  const edition = found
    ? `${String(ARCHETYPE_ORDER.indexOf(found.key) + 1).padStart(2, '0')}/${String(ARCHETYPE_ORDER.length).padStart(2, '0')} · Rebased ${year}`
    : `Rebased ${year}`;
  return {
    handle,
    archetype: found?.key ?? null,
    ...(found ? { title: found.title } : {}),
    ...(kpi ? { kpi } : {}),
    stats,
    scene: scenePaths(builderScene(found?.key ?? null), CARD_SCENE),
    edition,
    serial: `RB${yy}-${padded(merged)}`,
    bars: barcodeBars(merged * 1000 + reviewed),
    digits: `${yy}00${padded(merged)} ${padded(reviewed)}${yy}`,
    label: spokenLabel(handle, found?.title, kpi, stats),
  };
};

export const handleSize = (handle: string): number => Math.max(3.8, Math.min(6.4, 96 / handle.length));
