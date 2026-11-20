import { type ArchetypeFigures, type ArchetypeKey, archetype } from '../../index/archetype';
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
  archetype: ArchetypeKey | null;
  title?: string;
  stats: ReaderCardStat[];
  label: string;
}

export const CARD = {
  art: { aspect: 0.82, emblem: 0.92, faint: 0.22 },
} as const;

const viewWidth = Math.max(EMBLEM.width, EMBLEM.height / CARD.art.aspect) / CARD.art.emblem;

export const EMBLEM_VIEW = {
  x: -(viewWidth - EMBLEM.width) / 2,
  y: -(viewWidth * CARD.art.aspect - EMBLEM.height) / 2,
  width: viewWidth,
  height: viewWidth * CARD.art.aspect,
} as const;

export const TANUKI_VIEW = { x: 96, y: 97, width: 188, height: 186 } as const;
export const TANUKI_PATH =
  'M282.83,170.73l-.27-.69-26.14-68.22a6.81,6.81,0,0,0-2.69-3.24,7,7,0,0,0-8,.43,7,7,0,0,0-2.32,3.52l-17.65,54H154.29l-17.65-54A6.86,6.86,0,0,0,134.32,99a7,7,0,0,0-8-.43,6.87,6.87,0,0,0-2.69,3.24L97.44,170l-.26.69a48.54,48.54,0,0,0,16.1,56.1l.09.07.24.17,39.82,29.82,19.7,14.91,12,9.06a8.07,8.07,0,0,0,9.76,0l12-9.06,19.7-14.91,40.06-30,.1-.08A48.56,48.56,0,0,0,282.83,170.73Z';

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
    ...cell(totalMergedMRs, 'merged'),
    ...cell(totalReviewedMRs, 'reviewed'),
    ...(peak ? cell(peak.merged, `in ${MONTHS[peak.month]}`) : []),
    ...(top ? cell(top.merged, 'in top project') : []),
    ...(totalLinesAdded !== null && totalLinesDeleted !== null
      ? cell(totalLinesAdded - totalLinesDeleted, 'net lines', { signDisplay: 'exceptZero' })
      : []),
    ...(longestStreak ? cell(longestStreak.days, 'day streak') : []),
  ];
};

export const readerCard = (sources: ReaderCardSources, username: string): ReaderCard => {
  const found = archetype(sources);
  const handle = `@${username}`;
  const stats = readerCardStats(sources);
  return {
    handle,
    archetype: found?.key ?? null,
    ...(found ? { title: found.title } : {}),
    stats,
    label: [
      [handle, found?.title].filter(Boolean).join(', '),
      stats.map(({ value, label }) => `${value} ${label}`).join(', '),
    ].join('. '),
  };
};
