import type { StoryFigures } from '../storyFigures';
import type { FrameCopyText, Phrase } from './frameCopy';

type Trail = Pick<StoryFigures, 'contributions' | 'activeDays' | 'longestStreak' | 'dailyContributions'>;

const STREAK_SHOWN = 5;
const BIGGEST_DAY_SHOWN = 6;

export const shortDate = (isoDate: string): string =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export const streakShown = (streak: Trail['longestStreak']): streak is NonNullable<Trail['longestStreak']> =>
  !!streak && streak.days >= STREAK_SHOWN;

const headlineOf = (contributions: number): Phrase[] => {
  const count = { figure: contributions, key: true };
  if (contributions >= 400) return ['You made ', count, ' contributions. That’s a lot of road.'];
  if (contributions >= 100) return ['You made ', count, ' contributions along the way.'];
  if (contributions >= 10) return [count, ' contributions, each one moving you forward.'];
  if (contributions === 1) return [count, ' contribution, and your trail has begun.'];
  return [count, ' contributions. That’s how every trail begins.'];
};

export const trailCopy = ({ contributions, activeDays, longestStreak, dailyContributions }: Trail): FrameCopyText => {
  if (contributions <= 0) {
    return {
      headline: ['Your trail starts ', { figure: 'here', key: true }, '.'],
      body: [['Your first contribution lights up your first tile.']],
    };
  }
  const biggest = Math.max(0, ...dailyContributions);
  const across: Phrase[] =
    activeDays >= 2 ? ['Across ', { figure: activeDays }, ' days'] : ['On ', { figure: activeDays }, ' day'];
  const detail: Phrase[] = streakShown(longestStreak)
    ? [
        ', including a ',
        { figure: `${longestStreak.days}-day streak` },
        ` (${shortDate(longestStreak.from)} to ${shortDate(longestStreak.to)})`,
      ]
    : biggest >= BIGGEST_DAY_SHOWN
      ? [', with ', { figure: biggest }, ' on your biggest day']
      : [];
  const ahead = contributions < 10 ? ' There’s plenty of road ahead.' : '';
  return { headline: headlineOf(contributions), body: [[...across, ...detail, `.${ahead}`]] };
};
