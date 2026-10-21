import { formatFigure } from './frameProgress';

interface ActiveDaysFrameCopy {
  unit: string;
  share: string;
  visualisationLabel: string;
}

const days = (activeDays: number): string => (activeDays === 1 ? 'day' : 'days');

const shareOfYear = (activeDays: number, activeDaysPercent: number): string => {
  if (activeDays === 0) return "That's 0% of the year.";
  const percent = activeDaysPercent === 0 ? 'under 1%' : `${activeDaysPercent}%`;
  return `That's ${percent} of the year!`;
};

export const activeDaysFrameCopy = (activeDays: number, activeDaysPercent: number): ActiveDaysFrameCopy => ({
  unit: `${days(activeDays)} this year`,
  share: shareOfYear(activeDays, activeDaysPercent),
  visualisationLabel: `A grid lit in proportion to ${formatFigure(activeDays)} active ${days(activeDays)}`,
});
