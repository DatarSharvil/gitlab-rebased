import { ARCHETYPE_KEYS, ARCHETYPE_TITLES, type ArchetypeFigures, type ArchetypeKey, archetype } from '../archetype';
import { formatFigure } from '../figureFormat';
import { css, INK, type Rgb, TANUKI_ORANGE } from '../palette';
import { MONTHS, peakOf } from '../peakMonth';
import type { FrameCopyText } from '../phrases';
import type { StoryFigures } from '../storyFigures';
import { EMBLEM } from './emblems';

export const YOUR_CARD_EYEBROW = 'THE MAIN ROAD';

export const yourCardCopy = (): FrameCopyText => ({
  headline: ['You kept the ', { figure: 'main road', key: true }, ' open.'],
  body: [
    [
      'Thank you for building with GitLab this year. Every change, review and comment keeps the road open for whoever comes next. Keep building.',
    ],
  ],
});

export type YourCardSources = ArchetypeFigures &
  Pick<StoryFigures, 'monthlyMerges' | 'totalMergedMRs' | 'projectMerges' | 'longestStreak'>;

export interface RoadCardStat {
  value: string;
  label: string;
}

export interface RoadCard {
  handle: string;
  archetype: ArchetypeKey | null;
  title?: string;
  stats: RoadCardStat[];
  label: string;
}

export const CARD = {
  pad: 4.4,
  radius: 4,
  body: { angle: 165 },
  header: { size: 2.7, icon: 6.6, below: 2.6, spacing: 0.08 },
  art: { aspect: 0.82, radius: 1.2, emblem: 0.92, tanuki: 0.4, faint: 0.22 },
  handle: { above: 3.4, size: 7.4, spacing: -0.03, room: 130 },
  type: { above: 1.2, size: 2.9, spacing: 0.1 },
  stats: { above: 3.2, columns: 3, rowGap: 2.6, columnGap: 2, value: 6, gap: 0.8, label: 2.4 },
  landscape: { gap: 4, columns: 2 },
} as const;

const BODY: readonly (readonly [number, Rgb])[] = [
  [0, [37, 35, 45]],
  [0.6, [26, 25, 32]],
  [1, [29, 27, 37]],
];

export const CARD_INKS = {
  body: BODY.map(([offset, colour]) => [offset, css(colour)] as const),
  edge: css(INK, 0.16),
  art: css([22, 21, 28]),
  artEdge: css(INK, 0.1),
  header: css(INK, 0.7),
  text: css(INK),
  label: css(INK, 0.5),
  type: css(TANUKI_ORANGE),
} as const;

const viewWidth = EMBLEM.width / CARD.art.emblem;

export const EMBLEM_VIEW = {
  x: -(viewWidth - EMBLEM.width) / 2,
  y: -(viewWidth * CARD.art.aspect - EMBLEM.height) / 2,
  width: viewWidth,
  height: viewWidth * CARD.art.aspect,
} as const;

export const handleSize = (handle: string): number => Math.min(CARD.handle.size, CARD.handle.room / handle.length);

export const TANUKI_VIEW = { x: 96, y: 97, width: 188, height: 186 } as const;
export const TANUKI_PATH =
  'M282.83,170.73l-.27-.69-26.14-68.22a6.81,6.81,0,0,0-2.69-3.24,7,7,0,0,0-8,.43,7,7,0,0,0-2.32,3.52l-17.65,54H154.29l-17.65-54A6.86,6.86,0,0,0,134.32,99a7,7,0,0,0-8-.43,6.87,6.87,0,0,0-2.69,3.24L97.44,170l-.26.69a48.54,48.54,0,0,0,16.1,56.1l.09.07.24.17,39.82,29.82,19.7,14.91,12,9.06a8.07,8.07,0,0,0,9.76,0l12-9.06,19.7-14.91,40.06-30,.1-.08A48.56,48.56,0,0,0,282.83,170.73Z';

const cell = (value: number, label: string, options?: Intl.NumberFormatOptions): RoadCardStat[] => [
  { value: formatFigure(value, options), label },
];

const roadCardStats = ({
  totalMergedMRs,
  totalReviewedMRs,
  monthlyMerges,
  projectMerges,
  totalLinesAdded,
  totalLinesDeleted,
  longestStreak,
}: YourCardSources): RoadCardStat[] => {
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

export const roadCard = (sources: YourCardSources, username: string): RoadCard => {
  const found = archetype(sources);
  const handle = `@${username}`;
  const stats = roadCardStats(sources);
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

const TRAITS: Record<ArchetypeKey, string> = {
  guardian: 'Care',
  mentor: 'Influence',
  engine: 'Rhythm',
  pioneer: 'Reach',
  refactorer: 'Judgment',
  artisan: 'Craft',
};

export interface BuilderType {
  key: ArchetypeKey;
  title: string;
  trait: string;
  marked: boolean;
}

export const builderTypes = (reader: ArchetypeKey | null): BuilderType[] =>
  ARCHETYPE_KEYS.map((key) => ({ key, title: ARCHETYPE_TITLES[key], trait: TRAITS[key], marked: key === reader }));
