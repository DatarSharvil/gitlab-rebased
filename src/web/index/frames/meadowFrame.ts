import type { StoryFigures } from '../storyFigures';
import type { FrameCopyText } from './frameCopy';

export type Rhythm = 'morning' | 'afternoon' | 'evening' | 'steady' | 'new';

const SETTLED_FROM = 10;
const STEADY_BELOW = 0.4;

export const rhythmOf = ({ contributions, dayParts }: Pick<StoryFigures, 'contributions' | 'dayParts'>): Rhythm => {
  const total = dayParts.reduce((sum, { contributions: weight }) => sum + weight, 0);
  if (contributions < SETTLED_FROM || total <= 0) return 'new';
  const busiest = dayParts.reduce((best, part) => (part.contributions > best.contributions ? part : best));
  if (busiest.contributions / total < STEADY_BELOW) return 'steady';
  return busiest.part === 'night' ? 'evening' : busiest.part;
};

const COPY: Record<Rhythm, FrameCopyText> = {
  morning: {
    headline: ['Your energy peaks in the ', { figure: 'morning', key: true }, '.'],
    body: [['A fresh start is when you make the most progress.']],
  },
  afternoon: {
    headline: ['Your energy peaks in the ', { figure: 'afternoon', key: true }, '.'],
    body: [['Once the day is in full swing, so are you.']],
  },
  evening: {
    headline: ['Your energy peaks in the ', { figure: 'evening', key: true }, '.'],
    body: [['Your ideas flow best once the day settles.']],
  },
  steady: {
    headline: ['You’re a ', { figure: 'steady', key: true }, ' contributor.'],
    body: [['Active across the whole day.']],
  },
  new: {
    headline: ['Your rhythm is just ', { figure: 'taking shape', key: true }, '.'],
    body: [['The more you contribute, the clearer it gets.']],
  },
};

export const meadowCopy = (rhythm: Rhythm): FrameCopyText => COPY[rhythm];
