import type { StoryFigures } from '../storyFigures';
import { type FrameCopyText, type Phrase, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

export type PersonalBests = Pick<
  StoryFigures,
  'fastestMergeHours' | 'medianMergeHours' | 'longestStreak' | 'medianStreakDays' | 'longestOpen' | 'medianOpenDays'
>;

const HOURS_PER_DAY = 24;
const MINUTE = 1 / 60;
const TRACK_SLOTS = 12;
const USUAL_AT = 1;
const SLOTS_PER_DOUBLING = 1.3;

const tenths = (value: number): number => (value >= 10 ? Math.round(value) : Math.round(value * 10) / 10);

type Unit = 'minute' | 'hour' | 'day';

const SHORT: Record<Unit, [string, string]> = { minute: ['min', 'min'], hour: ['h', 'h'], day: ['day', 'days'] };

interface Length {
  figure: number;
  unit: Unit;
  under: boolean;
}

const lengthOf = (hours: number): Length => {
  if (hours < MINUTE) return { figure: 1, unit: 'minute', under: true };
  if (hours < 1) return { figure: Math.round(hours * 60), unit: 'minute', under: false };
  if (hours < HOURS_PER_DAY) return { figure: tenths(hours), unit: 'hour', under: false };
  return { figure: tenths(hours / HOURS_PER_DAY), unit: 'day', under: false };
};

export const shortLength = (hours: number): { figure: number; unit: string; under: boolean } => {
  const { figure, unit, under } = lengthOf(hours);
  return { figure, unit: plural(figure, ...SHORT[unit]), under };
};

const short = (hours: number): string => {
  const { figure, unit, under } = shortLength(hours);
  return `${under ? 'under ' : ''}${formatFigure(figure)} ${unit}`;
};

const COMPARISONS: readonly [from: number, to: number, text: string][] = [
  [2.5, 4, 'about as long as Apollo 11 took to reach the Moon'],
  [26, 33, 'about one full turn of the Moon’s phases'],
  [80, 100, 'about the length of a season'],
  [170, 270, 'about the length of a trip to Mars'],
  [340, 390, 'about one trip around the Sun'],
];

export const everydayLength = (days: number): string | undefined =>
  COMPARISONS.find(([from, to]) => days >= from && days <= to)?.[2];

export interface BestTrack {
  id: 'merge' | 'streak' | 'haul';
  name: string;
  best: string;
  usual: string;
  delta: string;
  usualAt: number;
  bestAt: number;
}

const track = (
  id: BestTrack['id'],
  name: string,
  bestHours: number,
  usualHours: number,
  multiple: number,
  faster: boolean,
): BestTrack => {
  const shown = tenths(Math.max(1, multiple));
  return {
    id,
    name,
    best: short(bestHours),
    usual: `usual ${short(usualHours)}`,
    delta:
      shown <= 1 ? 'right on your usual' : `▲ ${formatFigure(shown)}× ${faster ? 'faster than usual' : 'your usual'}`,
    usualAt: USUAL_AT,
    bestAt: Math.min(
      TRACK_SLOTS - 1,
      USUAL_AT + Math.max(1, Math.round(Math.log2(Math.max(1, multiple)) * SLOTS_PER_DOUBLING)),
    ),
  };
};

export const bestTracks = (bests: PersonalBests): BestTrack[] => {
  const { fastestMergeHours, medianMergeHours, longestStreak, medianStreakDays, longestOpen, medianOpenDays } = bests;
  const tracks: BestTrack[] = [];
  if (fastestMergeHours !== null && medianMergeHours !== null) {
    const multiple = medianMergeHours / Math.max(MINUTE, fastestMergeHours);
    tracks.push(track('merge', 'fastest merge', fastestMergeHours, medianMergeHours, multiple, true));
  }
  if (longestStreak && medianStreakDays !== null) {
    const usual = Math.max(MINUTE / HOURS_PER_DAY, medianStreakDays);
    tracks.push(
      track(
        'streak',
        'longest streak',
        longestStreak.days * HOURS_PER_DAY,
        usual * HOURS_PER_DAY,
        longestStreak.days / usual,
        false,
      ),
    );
  }
  if (longestOpen && medianOpenDays !== null) {
    const usual = Math.max(MINUTE / HOURS_PER_DAY, medianOpenDays);
    tracks.push(
      track(
        'haul',
        'longest haul',
        longestOpen.days * HOURS_PER_DAY,
        usual * HOURS_PER_DAY,
        longestOpen.days / usual,
        false,
      ),
    );
  }
  return tracks;
};

const spoken = (hours: number, key = false): Phrase[] => {
  const { figure, unit, under } = lengthOf(hours);
  return under ? [{ figure: 'under a minute', key }] : [{ figure, key }, ` ${plural(figure, unit)}`];
};

export const personalBestsFrameCopy = (bests: PersonalBests): FrameCopyText => {
  const { fastestMergeHours, longestStreak, longestOpen } = bests;
  const fastest = fastestMergeHours ?? undefined;
  const body: Phrase[][] = [];
  if (fastest !== undefined) body.push(['A merge in ', ...spoken(fastest, true), '.']);
  if (longestStreak) body.push(['A streak of ', ...spoken(longestStreak.days * HOURS_PER_DAY, !body.length), '.']);
  if (longestOpen) {
    const comparison = everydayLength(longestOpen.days);
    body.push([
      body.length ? 'And one that took ' : 'One merge request took ',
      ...spoken(longestOpen.days * HOURS_PER_DAY, !body.length),
      comparison ? `, ${comparison}.` : '.',
      ' You stuck with it, and you got there.',
    ]);
  }
  return {
    headline: body.length ? 'You went farther than ever.' : 'Your bests are still ahead.',
    body,
    caption: [
      ['fastest_merge', fastest === undefined ? undefined : short(fastest)],
      ['longest_streak', longestStreak ? short(longestStreak.days * HOURS_PER_DAY) : undefined],
      ['longest_haul', longestOpen ? short(longestOpen.days * HOURS_PER_DAY) : undefined],
    ],
  };
};
