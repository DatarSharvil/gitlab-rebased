import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

interface ActiveDaysFrameCopy {
  unit: string;
  share: string;
  visualisationLabel: string;
}

const shareOfYear = (activeDays: number, activeDaysPercent: number): string => {
  if (activeDays === 0) return "That's 0% of the year.";
  const percent = activeDaysPercent === 0 ? 'under 1%' : `${activeDaysPercent}%`;
  return `That's ${percent} of the year!`;
};

export const activeDaysFrameCopy = (activeDays: number, activeDaysPercent: number): ActiveDaysFrameCopy => ({
  unit: `${plural(activeDays, 'day')} this year`,
  share: shareOfYear(activeDays, activeDaysPercent),
  visualisationLabel: gridLabel(`${formatFigure(activeDays)} active ${plural(activeDays, 'day')}`),
});
