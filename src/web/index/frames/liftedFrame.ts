import { type FrameCopyText, plural } from './frameCopy';

export const liftedFrameCopy = (reviews: number, moved: number | null): FrameCopyText => ({
  headline: 'Most of what holds things together can’t be seen.',
  body:
    reviews === 0
      ? [['No reviews this year.']]
      : [
          [{ figure: reviews, key: true }, ` ${plural(reviews, 'review')}.`],
          [{ figure: moved || undefined }, ` ${plural(moved ?? 0, 'time')}, someone moved forward because you looked.`],
          ['Quiet work, big effect.'],
        ],
  fact: 'In a galaxy, most of the mass is matter we can’t see. We know it’s there by what it holds together.',
  caption: [
    ['reviews', reviews],
    ['moved_someone_forward', moved ?? undefined],
  ],
});
