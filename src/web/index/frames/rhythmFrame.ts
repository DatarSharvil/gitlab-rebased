import type { StoryFigures } from '../storyFigures';
import { capitalised, counted, type FrameCopyText, inWords, type Phrase, plural } from './frameCopy';
import { formatFigure } from './frameFigure';
import { MONTH_NAMES, rhythmPeak } from './rhythmStage';

type RhythmFigures = Pick<StoryFigures, 'monthlyMerges' | 'mergesPerWeek' | 'longestStreak'>;

const WEEKS_PER_MONTH = 365.25 / 12 / 7;

const TOOK_OFF = 1.5;

const beatOf = (mergesPerWeek: number | null): { count: number; per: 'week' | 'month' } | undefined => {
  if (mergesPerWeek === null) return undefined;
  if (mergesPerWeek >= 1) return { count: Math.round(mergesPerWeek), per: 'week' };
  const monthly = Math.round(mergesPerWeek * WEEKS_PER_MONTH);
  return monthly >= 1 ? { count: monthly, per: 'month' } : undefined;
};

export const rhythmCopy = ({ monthlyMerges, mergesPerWeek, longestStreak }: RhythmFigures): FrameCopyText => {
  const peak = rhythmPeak(monthlyMerges);
  const month = peak && MONTH_NAMES[peak.month];
  const perMonth = mergesPerWeek === null ? undefined : mergesPerWeek * WEEKS_PER_MONTH;
  const beat = peak && beatOf(mergesPerWeek);
  const body: Phrase[][] = [];

  if (peak && beat) {
    body.push([
      { figure: capitalised(inWords(beat.count)) },
      ` ${plural(beat.count, 'merge')} a ${beat.per}, steady as a heartbeat.`,
    ]);
    body.push(
      peak.merged >= TOOK_OFF * (perMonth ?? 0)
        ? ['Then ', { figure: month }, ': ', { figure: peak.merged, key: true }, ', and it took off.']
        : [{ figure: month }, ' ran highest, at ', { figure: peak.merged, key: true }, '.'],
    );
  } else if (peak) {
    body.push([
      { figure: month },
      ' was your busiest month, with ',
      { figure: peak.merged, key: true },
      ` ${plural(peak.merged, 'merge')}.`,
    ]);
  }

  return {
    headline: peak ? 'Your year had a pulse.' : 'Your rhythm is still to come.',
    body,
    fact: 'Your heart beats about 100,000 times a day and you never have to think about it. Good rhythm feels effortless.',
    caption: [
      ['peak', peak && `${month?.toLowerCase()}, ${formatFigure(peak.merged)}`],
      [
        'avg',
        peak && perMonth !== undefined ? `${formatFigure(perMonth, { maximumFractionDigits: 1 })} / month` : undefined,
      ],
      ['longest_streak', longestStreak ? counted(longestStreak.days, 'day') : undefined],
    ],
  };
};
