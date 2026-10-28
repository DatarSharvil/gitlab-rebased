import { HAIRLINE_INK, INK, MUTED_INK, type Rgb, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import {
  ART,
  type ArtPixel,
  CELL,
  clamp,
  type FrameStage,
  type StageMark,
  type StageMoment,
  smooth,
  type TextMark,
} from '../stage';
import type { StoryFigures } from '../storyFigures';
import { counted } from './frameCopy';
import { fencePixels, lanternGlows, rimPixels } from './trailClearing';
import { shortDate, streakShown } from './trailFrame';

type Trail = Pick<StoryFigures, 'contributions' | 'activeDays' | 'daysSoFar' | 'dailyContributions' | 'longestStreak'>;

const DAY_MS = 86_400_000;
const WEEKDAYS = 7;
const FEWEST_WEEKS = 53;
const MONTH_LETTERS = 'JFMAMJJASOND';
const SHARE_SHOWN = 15;
const COMMON_YEAR = 2001;

const CALENDAR = { width: 21, bottom: ROAD_LEVEL - 4.2, tile: 0.8, bevel: 0.05 } as const;
const ABOVE = { header: 2.45, share: 1.4, months: 0.45 } as const;
const BRACKET = { margin: 0.22, arm: 2, alpha: 0.28 } as const;
const STREAK = { below: 1, rule: 0.22 } as const;
const BEVEL = { light: 0.3, dark: 0.28 } as const;
const STREAK_CHAR = 0.53;
const REVEAL = { sweep: 0.9, streakFrom: 0.86 } as const;

const FOG: Rgb = [43, 40, 56];
const DEEP_FOG: Rgb = [31, 29, 41];
const SHADOW: Rgb = [0, 0, 0];
const LAVENDER: readonly Rgb[] = [
  [74, 63, 130],
  [106, 82, 179],
  [143, 115, 224],
  [201, 188, 242],
];
const EMBER: readonly Rgb[] = [
  [181, 72, 27],
  [252, 109, 38],
  [255, 154, 94],
  [255, 201, 166],
];
const LEVEL_TOPS = [2, 5, 10] as const;

export interface CalendarTile {
  day: number;
  column: number;
  row: number;
  count: number;
  streak: boolean;
}

const yearOf = (longestStreak: Trail['longestStreak']) =>
  longestStreak ? new Date(`${longestStreak.from}T00:00:00Z`).getUTCFullYear() : undefined;

const firstWeekday = (year: number | undefined) =>
  year === undefined ? 0 : new Date(Date.UTC(year, 0, 1)).getUTCDay();

const dayOfYear = (isoDate: string, year: number) =>
  (Date.parse(`${isoDate}T00:00:00Z`) - Date.UTC(year, 0, 1)) / DAY_MS;

const streakDays = (longestStreak: Trail['longestStreak']): ((day: number) => boolean) => {
  const year = yearOf(longestStreak);
  if (!streakShown(longestStreak) || year === undefined) return () => false;
  const [from, to] = [dayOfYear(longestStreak.from, year), dayOfYear(longestStreak.to, year)];
  return (day) => day >= from && day <= to;
};

export const calendarTiles = ({ dailyContributions, longestStreak }: Trail): CalendarTile[] => {
  const offset = firstWeekday(yearOf(longestStreak));
  const inStreak = streakDays(longestStreak);
  return dailyContributions.map((count, day) => ({
    day,
    column: Math.floor((day + offset) / WEEKDAYS),
    row: (day + offset) % WEEKDAYS,
    count,
    streak: inStreak(day),
  }));
};

const monthColumns = (longestStreak: Trail['longestStreak']): number[] => {
  const year = yearOf(longestStreak) ?? COMMON_YEAR;
  const offset = firstWeekday(yearOf(longestStreak));
  return Array.from({ length: 12 }, (_, month) =>
    Math.floor(((Date.UTC(year, month, 1) - Date.UTC(year, 0, 1)) / DAY_MS + offset) / WEEKDAYS),
  );
};

const levelOf = (count: number) => {
  const level = LEVEL_TOPS.findIndex((top) => count <= top);
  return level === -1 ? LEVEL_TOPS.length : level;
};

const tileColour = ({ count, streak }: CalendarTile): Rgb =>
  count > 0 ? ((streak ? EMBER : LAVENDER)[levelOf(count)] ?? INK) : FOG;

export const trailHeader = ({ contributions, activeDays, daysSoFar }: Trail): string[] => {
  const share = daysSoFar > 0 ? Math.round((activeDays / daysSoFar) * 100) : 0;
  return [
    `${counted(contributions, 'contribution')} · ${counted(activeDays, 'day')} explored`,
    ...(share >= SHARE_SHOWN ? [`${share}% of the year`] : []),
  ];
};

export const streakLabel = (longestStreak: Trail['longestStreak']): string | undefined =>
  streakShown(longestStreak)
    ? `▲ ${longestStreak.days}-day streak, ${shortDate(longestStreak.from)}–${shortDate(longestStreak.to)}`
    : undefined;

const px = (units: number) => Math.round(units / ART);

export const bracketPixels = (left: number, top: number, right: number, bottom: number): ArtPixel[] => {
  const [l, t, r, b] = [px(left), px(top), px(right), px(bottom)];
  const pixels: ArtPixel[] = [];
  for (const [x, y, dx, dy] of [
    [l, t, 1, 1],
    [r, t, -1, 1],
    [l, b, 1, -1],
    [r, b, -1, -1],
  ] as const) {
    pixels.push({ x, y, colour: INK });
    for (let step = 1; step <= BRACKET.arm; step++) {
      pixels.push({ x: x + dx * step, y, colour: INK }, { x, y: y + dy * step, colour: INK });
    }
  }
  return pixels;
};

export const streakRulePixels = (from: number, to: number, y: number): ArtPixel[] => {
  const [start, end, row] = [px(from), px(to), px(y)];
  const pixels: ArtPixel[] = [];
  for (let x = start; x <= end; x++) pixels.push({ x, y: row, colour: TANUKI_ORANGE });
  pixels.push({ x: start, y: row - 1, colour: TANUKI_ORANGE }, { x: end, y: row - 1, colour: TANUKI_ORANGE });
  return pixels;
};

const fogTile = (centre: { x: number; y: number }, size: number, alpha: number): StageMark[] => {
  const quarter = (size * CELL) / 4;
  return [
    { kind: 'square', ...centre, size, colour: DEEP_FOG, alpha },
    { kind: 'square', x: centre.x - quarter, y: centre.y - quarter, size: size / 2, colour: FOG, alpha },
    { kind: 'square', x: centre.x + quarter, y: centre.y + quarter, size: size / 2, colour: FOG, alpha },
  ];
};

const litTile = (centre: { x: number; y: number }, size: number, colour: Rgb, alpha: number): StageMark[] => {
  const bevel = CALENDAR.bevel;
  const edge = size - bevel / CELL;
  return [
    { kind: 'square', ...centre, size, colour, alpha },
    {
      kind: 'square',
      x: centre.x - bevel / 2,
      y: centre.y - bevel / 2,
      size: edge,
      colour: HAIRLINE_INK,
      alpha: alpha * BEVEL.light,
    },
    {
      kind: 'square',
      x: centre.x + bevel / 2,
      y: centre.y + bevel / 2,
      size: edge,
      colour: SHADOW,
      alpha: alpha * BEVEL.dark,
    },
    { kind: 'square', ...centre, size: size - (2 * bevel) / CELL, colour, alpha },
  ];
};

const text = (mark: Omit<TextMark, 'kind' | 'size'>): StageMark => ({ kind: 'text', size: 'label', ...mark });

export const trailStage = (trail: Trail): FrameStage => {
  const tiles = calendarTiles(trail);
  const columns = Math.max(FEWEST_WEEKS, ...tiles.map(({ column }) => column + 1));
  const pitch = CALENDAR.width / columns;
  const left = -CALENDAR.width / 2;
  const top = CALENDAR.bottom - WEEKDAYS * pitch;
  const size = (pitch * CALENDAR.tile) / CELL;
  const centreOf = ({ column, row }: Pick<CalendarTile, 'column' | 'row'>) => ({
    x: left + (column + 0.5) * pitch,
    y: top + (row + 0.5) * pitch,
  });
  const header = trailHeader(trail);
  const months = monthColumns(trail.longestStreak);
  const streak = streakLabel(trail.longestStreak);
  const streakTiles = tiles.filter((tile) => tile.streak);
  const streakCentre =
    streakTiles.length > 0
      ? (left * 2 + ((streakTiles[0]?.column ?? 0) + (streakTiles.at(-1)?.column ?? 0) + 1) * pitch) / 2
      : 0;
  const streakReach = CALENDAR.width / 2 - ((streak?.length ?? 0) * STREAK_CHAR) / 2;
  const half = (pitch * CALENDAR.tile) / 2;
  const lastColumn = columns - 1;
  const calendarBottom = top + (WEEKDAYS - 0.5) * pitch + half;
  const brackets = bracketPixels(
    left + pitch / 2 - half - BRACKET.margin,
    top + pitch / 2 - half - BRACKET.margin,
    left + (lastColumn + 0.5) * pitch + half + BRACKET.margin,
    calendarBottom + BRACKET.margin,
  );
  const firstStreak = streakTiles[0];
  const lastStreak = streakTiles.at(-1);
  const streakMarkings =
    streak && firstStreak && lastStreak
      ? streakRulePixels(
          centreOf({ column: firstStreak.column, row: 0 }).x - half,
          centreOf({ column: lastStreak.column, row: 0 }).x + half,
          calendarBottom + STREAK.rule,
        )
      : [];

  return {
    label: `Your year's calendar above the road, ${counted(trail.activeDays, 'day')} lit`,
    side: 'right',
    road: ROAD_LEVEL,
    backdrop: 'void',
    scenery: ({ arrive, time }: StageMoment) => [
      { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: INK, alpha: smooth(arrive), pixels: rimPixels() },
      { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: INK, alpha: smooth(arrive), pixels: fencePixels() },
      ...lanternGlows(time, smooth(arrive)),
    ],
    marks: ({ arrive }: StageMoment) => {
      const shown = smooth(arrive);
      const sweep = smooth(arrive / REVEAL.sweep);
      const streakAlpha = clamp((arrive - REVEAL.streakFrom) / (1 - REVEAL.streakFrom));
      const tileMarks: StageMark[] = tiles.flatMap((tile) => {
        const lit = tile.count > 0 && sweep >= (tile.column / columns) * REVEAL.sweep;
        return lit ? litTile(centreOf(tile), size, tileColour(tile), shown) : fogTile(centreOf(tile), size, shown);
      });
      const frameMarks: StageMark[] = [
        { kind: 'pixels', x: 0, y: 0, colour: INK, alpha: shown * BRACKET.alpha, pixels: brackets },
        ...(streakMarkings.length
          ? [{ kind: 'pixels', x: 0, y: 0, colour: TANUKI_ORANGE, alpha: streakAlpha, pixels: streakMarkings } as const]
          : []),
      ];
      const headerMarks = header.map((line, index) =>
        text({
          x: 0,
          y: top - (index === header.length - 1 ? ABOVE.share : ABOVE.header),
          text: line,
          align: 'center',
          colour: INK,
          alpha: shown * 0.7,
        }),
      );
      const monthMarks = months.map((column, month) =>
        text({
          x: left + column * pitch,
          y: top - ABOVE.months,
          text: MONTH_LETTERS[month] ?? '',
          align: 'left',
          colour: MUTED_INK,
          alpha: shown * 0.7,
        }),
      );
      const streakMarks = streak
        ? [
            text({
              x: Math.min(Math.max(streakCentre, -streakReach), streakReach),
              y: CALENDAR.bottom + STREAK.below,
              text: streak,
              align: 'center',
              colour: TANUKI_ORANGE,
              alpha: streakAlpha,
            }),
          ]
        : [];
      return [...headerMarks, ...monthMarks, ...tileMarks, ...frameMarks, ...streakMarks];
    },
  };
};
