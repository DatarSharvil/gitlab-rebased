import { stagePhases, stageProgress } from '../stage';
import type { StoryFigures } from '../storyFigures';
import { type FrameCopyText, type Phrase, plural } from './frameCopy';
import { formatFigure } from './frameFigure';
import { multipliedAt } from './multiplyStage';

type Multiplied = Pick<StoryFigures, 'totalMergedMRs' | 'longestOpen'>;

const FACT = 'You began as a single cell. Now look at you: tens of trillions.';

export const rolledCount = (progress: number, total: number): number =>
  multipliedAt(stagePhases(stageProgress(progress)).action, total);

const body = (total: number, shown: number, days: number | undefined): (readonly Phrase[])[] => {
  if (total === 0) return [['Nothing merged this year, yet.']];
  if (total === 1) {
    return [
      days === undefined
        ? [{ figure: 1, key: true }, ' merge request, something you made real.']
        : [
            { figure: 1, key: true },
            ' merge request, something you made real in ',
            { figure: days },
            ` ${plural(days, 'day')}.`,
          ],
    ];
  }
  return [
    ['Into ', { figure: shown, key: true }, '.'],
    days === undefined
      ? ['Every one of them something you made real.']
      : [
          'Every one of them something you made real, even the one that took ',
          { figure: days },
          ` ${plural(days, 'day')}.`,
        ],
  ];
};

const HEADLINES = ['Still a single cell.', 'Then it became real.', 'Then it multiplied.'];

export const multiplyCopy = ({ totalMergedMRs, longestOpen }: Multiplied, shown: number): FrameCopyText => ({
  headline: HEADLINES[Math.min(totalMergedMRs, 2)] ?? 'Then it multiplied.',
  body: body(totalMergedMRs, shown, longestOpen?.days),
  fact: FACT,
  caption: [['shipped', `${formatFigure(totalMergedMRs)} ${plural(totalMergedMRs, 'MR')}`]],
});
