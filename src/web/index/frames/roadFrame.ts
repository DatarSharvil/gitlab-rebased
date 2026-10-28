import type { StoryFigures } from '../storyFigures';
import { type FrameCopyText, plural } from './frameCopy';

export const roadCopy = ({ totalMergedMRs }: Pick<StoryFigures, 'totalMergedMRs'>): FrameCopyText =>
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
        body: [['Your first merged change will be your first footprint.']],
      };
