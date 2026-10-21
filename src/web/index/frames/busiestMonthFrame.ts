import type { FrameBlocks } from '../blockLayer';
import { NOT_AVAILABLE, type StoryFigures } from '../storyFigures';
import { counted, gridLabel, plural } from './frameCopy';

export const busiestMonthCopy = ({ month, count }: StoryFigures['busiestMonth']) => {
  const hasMonth = month !== NOT_AVAILABLE;
  const unit = plural(count, 'merge request shipped', 'merge requests shipped');
  return {
    lead: hasMonth ? 'Your busiest month was' : 'No month stood out this year',
    month: hasMonth ? month : null,
    unit,
    cheer: hasMonth ? '🔥 You were on fire!' : null,
  };
};

export const busiestMonthBlocks = ({
  busiestMonth: { month, count },
}: Pick<StoryFigures, 'busiestMonth'>): FrameBlocks => {
  const shipped = `${counted(count, 'merge request')} shipped`;
  return { value: count, label: gridLabel(month === NOT_AVAILABLE ? shipped : `${shipped} in ${month}`) };
};
