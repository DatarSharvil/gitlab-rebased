import { INK, MUTED_INK, type Rgb, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import {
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
import { shortDate, streakShown } from './trailFrame';

type Trail = Pick<StoryFigures, 'contributions' | 'activeDays' | 'daysSoFar' | 'dailyContributions' | 'longestStreak'>;

const DAY_MS = 86_400_000;
const WEEKDAYS = 7;
const FEWEST_WEEKS = 53;
const MONTH_LETTERS = 'JFMAMJJASOND';
const SHARE_SHOWN = 15;
const COMMON_YEAR = 2001;

const CALENDAR = { width: 22, bottom: ROAD_LEVEL - 4.2, tile: 0.78 } as const;
const ABOVE = { header: 2.45, share: 1.4, months: 0.45 } as const;
const STREAK_BELOW = 0.8;
const STREAK_CHAR = 0.53;
const REVEAL = { sweep: 0.9, streakFrom: 0.86 } as const;

const FOG: Rgb = [43, 40, 56];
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

const POST: Rgb = [124, 117, 155];
const LANTERN: readonly Rgb[] = [
  [255, 201, 166],
  [252, 109, 38],
];
const FENCE = { posts: [-42, -28, -14, 14, 28, 42], top: -7, bottom: 6 } as const;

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

export const fencePixels = (): ArtPixel[] =>
  FENCE.posts.flatMap((x, index) => {
    const pixels: ArtPixel[] = [];
    for (let y = FENCE.top; y <= FENCE.bottom; y++) pixels.push({ x, y, colour: POST }, { x: x + 1, y, colour: POST });
    for (const y of [FENCE.top, FENCE.bottom]) {
      pixels.push({ x: x - 1, y, colour: POST }, { x: x + 2, y, colour: POST });
    }
    if (index % 2 === 0) {
      LANTERN.forEach((colour, step) => {
        pixels.push({ x: x + 2, y: FENCE.top + 1 + step, colour });
      });
    }
    return pixels;
  });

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

  return {
    label: `Your year's calendar above the road, ${counted(trail.activeDays, 'day')} lit`,
    side: 'right',
    road: ROAD_LEVEL,
    backdrop: 'void',
    scenery: ({ arrive }: StageMoment) => [
      { kind: 'pixels', x: 0, y: ROAD_LEVEL, colour: POST, alpha: smooth(arrive), pixels: fencePixels() },
    ],
    marks: ({ arrive }: StageMoment) => {
      const shown = smooth(arrive);
      const sweep = smooth(arrive / REVEAL.sweep);
      const streakAlpha = clamp((arrive - REVEAL.streakFrom) / (1 - REVEAL.streakFrom));
      const tileMarks: StageMark[] = tiles.map((tile) => {
        const lit = tile.count > 0 && sweep >= (tile.column / columns) * REVEAL.sweep;
        const colour = lit ? tileColour(tile) : FOG;
        return { kind: 'square', ...centreOf(tile), size, colour, alpha: shown };
      });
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
              y: CALENDAR.bottom + STREAK_BELOW,
              text: streak,
              align: 'center',
              colour: TANUKI_ORANGE,
              alpha: streakAlpha,
            }),
          ]
        : [];
      return [...headerMarks, ...monthMarks, ...tileMarks, ...streakMarks];
    },
  };
};
