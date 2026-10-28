import { BG, INK, MUTED_INK, mix, PEACH, PURPLE, type Rgb, SOFT_INK, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { type ArtPixel, clamp, type FrameStage, type StageMark, type StageMoment, smoother } from '../stage';

const WOOD_TONE = mix(PEACH, MUTED_INK, 0.5);

const INKS = {
  wood: mix(BG, WOOD_TONE, 0.45),
  grain: mix(BG, WOOD_TONE, 0.6),
  banner: mix(BG, PURPLE, 0.38),
  hem: mix(BG, PURPLE, 0.82),
  side: mix(BG, PURPLE, 0.6),
  clip: mix(SOFT_INK, PEACH, 0.3),
  branch: mix(PURPLE, SOFT_INK, 0.5),
  leaf: mix(PURPLE, SOFT_INK, 0.4),
  bud: mix(PURPLE, INK, 0.65),
  root: INK,
  you: TANUKI_ORANGE,
} as const satisfies Record<string, Rgb>;

const POSTS = [-21, 18] as const;
const POST = { top: -54, width: 3 } as const;
const BAR = { left: -24, top: -55, width: 48, height: 3 } as const;
const BANNER = { left: -18, top: -52, width: 36, height: 32 } as const;
const TAB = { width: 6, long: 4, short: 2 } as const;
const CLIPS = [-14, -5, 5, 14] as const;
const ROWS = [[0], [-7, 7], [-12, -4, 4, 12], [-14, -9, -4, 0, 4, 9, 14], [-14, -11, -7, -4, 0, 4, 7, 11, 14]] as const;
const ROW_Y = [-44, -39, -34, -29, -24] as const;
const YOU = { row: 4, column: 6 } as const;
const BRANCH_ALPHA = 0.6;
const HALO = { least: 0.16, pulse: 0.14, rate: 1.25 } as const;
const GROW = { rate: 1.4, row: 0.17, column: 0.012, span: 0.1 } as const;
const KEY_Y = 8;

const rect = (left: number, top: number, width: number, height: number, colour: Rgb, alpha = 1): ArtPixel[] =>
  Array.from({ length: width * height }, (_, index) => ({
    x: left + (index % width),
    y: top + Math.floor(index / width),
    colour,
    alpha,
  }));

const BOARD: ArtPixel[] = [
  ...POSTS.flatMap((left) => [
    ...rect(left, POST.top, POST.width, -POST.top, INKS.wood),
    ...rect(left, POST.top, 1, -POST.top, INKS.grain),
  ]),
  ...rect(BAR.left, BAR.top, BAR.width, BAR.height, INKS.wood),
  ...rect(BAR.left, BAR.top, BAR.width, 1, INKS.grain),
  ...rect(BANNER.left, BANNER.top, BANNER.width, BANNER.height, INKS.banner),
  ...rect(BANNER.left, BANNER.top, BANNER.width, 1, INKS.hem),
  ...rect(BANNER.left, BANNER.top, 1, BANNER.height, INKS.side),
  ...rect(BANNER.left + BANNER.width - 1, BANNER.top, 1, BANNER.height, INKS.side),
  ...Array.from({ length: BANNER.width / TAB.width }, (_, tab) =>
    rect(
      BANNER.left + tab * TAB.width,
      BANNER.top + BANNER.height,
      TAB.width,
      tab % 2 === 0 ? TAB.long : TAB.short,
      INKS.banner,
    ),
  ).flat(),
  ...CLIPS.flatMap((x) => rect(x, BAR.top + 2, 1, 2, INKS.clip)),
];

const grown = (action: number, row: number, column: number) =>
  clamp((action * GROW.rate - (row * GROW.row + column * GROW.column)) / GROW.span);

const parentOf = (row: number, x: number): number =>
  (ROWS[row - 1] ?? []).reduce(
    (best, at) => (Math.abs(at - x) < Math.abs(best - x) ? at : best),
    Number.POSITIVE_INFINITY,
  );

const branches = (action: number): ArtPixel[] =>
  ROWS.slice(1).flatMap((xs, index) => {
    const row = index + 1;
    const [top, y] = [ROW_Y[index] ?? 0, ROW_Y[row] ?? 0];
    const middle = Math.round((top + y) / 2);
    return xs.flatMap((x, column) => {
      const alpha = BRANCH_ALPHA * grown(action, row, column);
      if (alpha <= 0) return [];
      const from = parentOf(row, x);
      return [
        ...rect(from, top + 1, 1, middle - top, INKS.branch, alpha),
        ...rect(Math.min(from, x), middle, Math.abs(x - from) + 1, 1, INKS.branch, alpha),
        ...rect(x, middle, 1, y - middle, INKS.branch, alpha),
      ];
    });
  });

const leafInk = (row: number, column: number): Rgb =>
  row === YOU.row && column === YOU.column
    ? INKS.you
    : row === 0
      ? INKS.root
      : (row + column) % 3 === 0
        ? INKS.bud
        : INKS.leaf;

const leaves = (action: number, time: number): ArtPixel[] =>
  ROWS.flatMap((xs, row) =>
    xs.flatMap((x, column) => {
      const alpha = grown(action, row, column);
      if (alpha <= 0) return [];
      const y = ROW_Y[row] ?? 0;
      const you = row === YOU.row && column === YOU.column;
      const pulse = 0.5 + 0.5 * Math.cos(HALO.rate * time);
      return [
        ...(you ? rect(x - 2, y - 2, 4, 4, INKS.you, alpha * (HALO.least + HALO.pulse * pulse)) : []),
        ...rect(x - 1, y - 1, 2, 2, leafInk(row, column), alpha),
      ];
    }),
  );

const board = ({ arrive }: StageMoment): StageMark[] => [
  { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: INKS.banner, alpha: smoother(arrive), pixels: BOARD },
];

const tree = ({ action, time }: StageMoment): StageMark[] => [
  {
    kind: 'pixels',
    x: 0,
    y: ROAD_LEVEL,
    colour: INKS.leaf,
    alpha: 1,
    pixels: [...branches(action), ...leaves(action, time)],
  },
];

export const buildWithGitLabStage = (): FrameStage => ({
  label: 'A banner on two poles with a commit tree branching across it, one orange dot that is you',
  side: 'right',
  road: ROAD_LEVEL,
  backdrop: 'void',
  key: { y: KEY_Y, lines: ['One dot = one builder. The orange one is you.'] },
  scenery: board,
  marks: tree,
});
