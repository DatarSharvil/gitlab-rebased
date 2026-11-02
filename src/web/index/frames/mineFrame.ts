import type { StoryFigures } from '../storyFigures';
import type { FrameCopyText, Phrase } from './frameCopy';

type Mine = Pick<StoryFigures, 'contributions' | 'activeDays' | 'longestStreak' | 'dailyContributions'>;

const STREAK_SHOWN = 5;
const BIGGEST_DAY_SHOWN = 6;

const shortDate = (isoDate: string): string =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const headlineOf = (contributions: number): Phrase[] => {
  const count = { figure: contributions, key: true };
  if (contributions >= 400) return ['You forged ', count, ' contributions. That’s quite a haul.'];
  if (contributions >= 100) return ['You forged ', count, ' contributions this year.'];
  if (contributions >= 10) return [count, ' contributions, forged one by one.'];
  if (contributions === 1) return [count, ' contribution, the first one you forged.'];
  return [count, ' contributions forged. Every haul starts somewhere.'];
};

const daysOf = ({ activeDays, longestStreak, dailyContributions }: Mine): Phrase[] | undefined => {
  const streak = longestStreak && longestStreak.days >= STREAK_SHOWN ? longestStreak : undefined;
  const dates = streak ? ` (${shortDate(streak.from)} to ${shortDate(streak.to)})` : '';
  if (activeDays <= 0) {
    return streak ? ['Your longest streak ran ', { figure: streak.days }, ` days${dates}.`] : undefined;
  }
  const across: Phrase[] =
    activeDays >= 2 ? ['Across ', { figure: activeDays }, ' days'] : ['On ', { figure: activeDays }, ' day'];
  const biggest = Math.max(0, ...dailyContributions);
  if (streak) return [...across, ', including a ', { figure: `${streak.days}-day streak` }, `${dates}.`];
  if (biggest >= BIGGEST_DAY_SHOWN) return [...across, ', with ', { figure: biggest }, ' on your biggest day.'];
  return [...across, '.'];
};

export const mineCopy = (mine: Mine): FrameCopyText => {
  const { contributions } = mine;
  if (contributions <= 0) {
    return {
      headline: ['Your forge is ready to ', { figure: 'fire up', key: true }, '.'],
      body: [['Your first contribution starts the haul.']],
    };
  }
  const days = daysOf(mine);
  return {
    headline: headlineOf(contributions),
    body: [...(days ? [days] : []), ...(contributions < 10 ? [['There’s plenty more to forge.']] : [])],
  };
};
