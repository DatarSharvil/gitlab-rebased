import type { StoryFigures } from '../storyFigures';
import { formatFigure } from './frameProgress';

const NO_MONTH = 'N/A';

export const busiestMonthCopy = ({ month, count }: StoryFigures['busiestMonth']) => {
  const hasMonth = month !== NO_MONTH;
  const unit = count === 1 ? 'merge request shipped' : 'merge requests shipped';
  const shipped = `${formatFigure(count)} ${unit}`;
  return {
    lead: hasMonth ? 'Your busiest month was' : 'No month stood out this year',
    month: hasMonth ? month : null,
    unit,
    cheer: hasMonth ? '🔥 You were on fire!' : null,
    visualisationLabel: hasMonth ? `${shipped} in ${month}` : shipped,
  };
};
