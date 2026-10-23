import { type FrameCopyText, plural } from './frameCopy';

export const liftedFrameCopy = (reviews: number | undefined): FrameCopyText => ({
  headline: 'Most of what holds things together can’t be seen.',
  body: [
    reviews === 0
      ? ['No reviews this year.']
      : [{ figure: reviews, key: true }, ` ${plural(reviews ?? 0, 'review')}. Quiet work, big effect.`],
  ],
  fact: 'In a galaxy, most of the mass is matter we can’t see. We know it’s there by what it holds together.',
  caption: [['reviews', reviews]],
});
