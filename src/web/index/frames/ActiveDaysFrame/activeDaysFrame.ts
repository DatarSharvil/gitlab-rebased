import { daysInYear } from '../../../figures/activity';

const percentOf = (activeDays: number, yearLength: number): string => {
  if (activeDays >= yearLength) return '100%';
  const percent = Math.round((activeDays / yearLength) * 100);
  if (percent === 0) return 'under 1%';
  if (percent === 100) return 'over 99%';
  return `${percent}%`;
};

export const shareOfYear = (activeDays: number, gitlabYear: string): string =>
  activeDays === 0 ? "That's 0% of the year." : `That's ${percentOf(activeDays, daysInYear(gitlabYear))} of the year!`;
