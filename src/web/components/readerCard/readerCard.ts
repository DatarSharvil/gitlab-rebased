import type { Archetype, ArchetypeFigures, ArchetypeKey } from '../../index/archetype';
import { builderTypeCopy, PRIVATE_YEAR_WHY } from '../../index/archetypeCopy';
import type { LevelCopyText } from '../../index/phrases';
import type { RunPlan } from '../../index/runPlan';
import type { StoryFigures } from '../../index/storyFigures';
import { type FigureOptions, formatFigure } from '../figureFormat';
import { MONTHS, peakOf } from '../months';
import { EMBLEM } from './emblems';

type ReaderCardSources = ArchetypeFigures &
  Pick<StoryFigures, 'monthlyMerges' | 'totalMergedMRs' | 'projectMerges' | 'longestStreak'>;

interface ReaderCardStat {
  value: string;
  label: string;
}

interface ReaderCard {
  handle: string;
  archetype: ArchetypeKey;
  title: string;
  stats: ReaderCardStat[];
  label: string;
}

export const CARD = {
  art: { aspect: 0.82, emblem: 0.92 },
} as const;

const viewWidth = Math.max(EMBLEM.width, EMBLEM.height / CARD.art.aspect) / CARD.art.emblem;

export const EMBLEM_VIEW = {
  x: -(viewWidth - EMBLEM.width) / 2,
  y: -(viewWidth * CARD.art.aspect - EMBLEM.height) / 2,
  width: viewWidth,
  height: viewWidth * CARD.art.aspect,
} as const;

const cell = (value: number, label: string, options?: FigureOptions): ReaderCardStat[] => [
  { value: formatFigure(value, options), label },
];

const readerCardStats = ({
  totalMergedMRs,
  totalReviewedMRs,
  monthlyMerges,
  projectMerges,
  totalLinesAdded,
  totalLinesDeleted,
  longestStreak,
}: ReaderCardSources): ReaderCardStat[] => {
  const peak = peakOf(monthlyMerges);
  const [top] = projectMerges;
  return [
    ...(totalMergedMRs ? cell(totalMergedMRs, 'merged') : []),
    ...(totalReviewedMRs ? cell(totalReviewedMRs, 'reviewed') : []),
    ...(peak ? cell(peak.merged, `in ${MONTHS[peak.month]}`) : []),
    ...(top ? cell(top.merged, 'in top project') : []),
    ...(totalLinesAdded !== null && totalLinesDeleted !== null && totalLinesAdded + totalLinesDeleted > 0
      ? cell(totalLinesAdded - totalLinesDeleted, 'net lines', { signDisplay: 'exceptZero' })
      : []),
    ...(longestStreak ? cell(longestStreak.days, 'day streak') : []),
  ];
};

export const readerCopy = (
  figures: ArchetypeFigures,
  { privateYear, archetype }: Pick<RunPlan, 'privateYear' | 'archetype'>,
): LevelCopyText =>
  privateYear
    ? { headline: ['You’re ', { figure: archetype.title, key: true }, '.'], body: [[PRIVATE_YEAR_WHY]] }
    : builderTypeCopy(figures, archetype);

export const readerCard = (sources: ReaderCardSources, found: Archetype, username: string): ReaderCard => {
  const handle = `@${username}`;
  const stats = readerCardStats(sources);
  return {
    handle,
    archetype: found.key,
    title: found.title,
    stats,
    label: [`${handle}, ${found.title}`, stats.map(({ value, label }) => `${value} ${label}`).join(', ')]
      .filter(Boolean)
      .join('. '),
  };
};
