import { daysInYear } from '../../figures/activity';
import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

interface ActiveDaysFrameCopy {
  unit: string;
  share: string;
  visualisationLabel: string;
}

const percentOf = (activeDays: number, yearLength: number): string => {
  if (activeDays >= yearLength) return '100%';
  const percent = Math.round((activeDays / yearLength) * 100);
  if (percent === 0) return 'under 1%';
  if (percent === 100) return 'over 99%';
  return `${percent}%`;
};

const shareOfYear = (activeDays: number, gitlabYear: string): string =>
  activeDays === 0 ? "That's 0% of the year." : `That's ${percentOf(activeDays, daysInYear(gitlabYear))} of the year!`;

export const activeDaysFrameCopy = (activeDays: number, gitlabYear: string): ActiveDaysFrameCopy => ({
  unit: `${plural(activeDays, 'day')} this year`,
  share: shareOfYear(activeDays, gitlabYear),
  visualisationLabel: gridLabel(`${formatFigure(activeDays)} active ${plural(activeDays, 'day')}`),
});
