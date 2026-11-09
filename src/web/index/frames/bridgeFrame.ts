import { type LevelCopyText, plural } from '../phrases';
import type { StoryFigures } from '../storyFigures';

export const bridgeCopy = ({ totalMergedMRs }: Pick<StoryFigures, 'totalMergedMRs'>): LevelCopyText =>
  totalMergedMRs > 0
    ? {
        headline: [
          'This year, you shipped ',
          { figure: totalMergedMRs, key: true },
          ` ${plural(totalMergedMRs, 'change')}.`,
        ],
        body: [['Each one went through review and landed.']],
      }
    : {
        headline: ['Your road is ', { figure: 'open', key: true }, '.'],
        body: [['Your first merged change will lay the first plank.']],
      };
