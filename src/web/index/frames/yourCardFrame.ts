import { ARCHETYPE_KEYS, type ArchetypeFigures, type ArchetypeKey, archetype } from '../archetype';
import { css, LAVENDER, mix, TANUKI_ORANGE } from '../palette';
import { lcg } from '../stageLayouts';
import type { StoryFigures } from '../storyFigures';
import { builderScene, SCENE_INKS, type SceneCrop, type ScenePath, scenePaths } from './builderScene';
import { MONTHS, peakOf } from './climbFrame';
import type { FrameCopyText } from './frameCopy';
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

export type YourCardSources = ArchetypeFigures &
  Pick<StoryFigures, 'monthlyMerges' | 'totalMergedMRs' | 'longestStreak'>;

export const CARD_SCENE: SceneCrop = { left: 6, top: 8, width: 98, height: 84 };

export const CARD_SQUARE: SceneCrop = { left: 7, top: 0, width: 92, height: 92 };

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

const NIGHT = SCENE_INKS[0] ?? LAVENDER;

export const CARD_INKS = {
  card: css(LAVENDER),
  print: css(mix(LAVENDER, NIGHT, 0.55)),
  edge: css(mix(LAVENDER, NIGHT, 0.3)),
  panel: css(NIGHT),
  outline: css(mix(LAVENDER, [255, 255, 255], 0.35)),
  rule: css(mix(LAVENDER, NIGHT, 0.6)),
  orange: css(TANUKI_ORANGE),
  rim: '#1b1a22',
  white: '#fff',
} as const;

export const BARCODE_WIDTH = 96;

export const LEDGER_DASHES = [0, 1, 2].flatMap((column) =>
  [0, 1, 2, 3, 4].map((row) => [column * 9, row * 4] as const),
);

export const SPARKLE_PATH = 'M5 0L5.8 4.2L10 5L5.8 5.8L5 10L4.2 5.8L0 5L4.2 4.2Z';

export const TANUKI_VIEW = { x: 96, y: 97, width: 188, height: 186 } as const;
export const TANUKI_PATH =
  'M282.83,170.73l-.27-.69-26.14-68.22a6.81,6.81,0,0,0-2.69-3.24,7,7,0,0,0-8,.43,7,7,0,0,0-2.32,3.52l-17.65,54H154.29l-17.65-54A6.86,6.86,0,0,0,134.32,99a7,7,0,0,0-8-.43,6.87,6.87,0,0,0-2.69,3.24L97.44,170l-.26.69a48.54,48.54,0,0,0,16.1,56.1l.09.07.24.17,39.82,29.82,19.7,14.91,12,9.06a8.07,8.07,0,0,0,9.76,0l12-9.06,19.7-14.91,40.06-30,.1-.08A48.56,48.56,0,0,0,282.83,170.73Z';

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
  const next = lcg(seed);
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
    ? `${String(ARCHETYPE_KEYS.indexOf(found.key) + 1).padStart(2, '0')}/${String(ARCHETYPE_KEYS.length).padStart(2, '0')} · Rebased ${year}`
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
