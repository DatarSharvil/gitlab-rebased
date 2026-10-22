import { NOT_AVAILABLE } from '../../storyFigures';

export const busiestMonthCopy = (month: string) => {
  const hasMonth = month !== NOT_AVAILABLE;
  return {
    lead: hasMonth ? 'Your busiest month was' : 'No month stood out this year',
    month: hasMonth ? month : null,
    cheer: hasMonth ? '🔥 You were on fire!' : null,
  };
};
