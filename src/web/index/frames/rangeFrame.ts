import type { StoryFigures } from '../storyFigures';
import { campName } from './campFrame';
import type { FrameCopyText, Phrase } from './frameCopy';

export const rangeCopy = ({ projectMerges }: Pick<StoryFigures, 'projectMerges'>): FrameCopyText => {
  const count = projectMerges.length;
  if (count <= 0) {
    return {
      headline: ['Your range is just ', { figure: 'opening up', key: true }, '.'],
      body: [['Your first project will be your first star.']],
    };
  }
  const biggest = { figure: campName(projectMerges[0]?.name) };
  const others = projectMerges
    .slice(1)
    .flatMap(({ name }) => (name ? [name] : []))
    .slice(0, 2);
  const more = Math.max(0, count - 1 - others.length);
  const number = { figure: count, key: true };
  const headline: Phrase[] =
    count >= 10
      ? ['Your trail branched into ', number, ' projects.']
      : count >= 4
        ? ['You left your mark on ', number, ' projects.']
        : count >= 2
          ? ['You contributed to ', number, ' projects.']
          : ['You gave ', { ...biggest, key: true }, ' your focus.'];
  const body: Phrase[] =
    count >= 4
      ? [
          'Your biggest was ',
          biggest,
          others.length ? `, with trails in ${others.join(', ')}${more ? ` and ${more} more` : ''}.` : '.',
        ]
      : count >= 2
        ? ['Your biggest was ', biggest, others[0] ? `, plus ${others[0]}.` : '.']
        : ['Every contribution landed in one place.'];
  return { headline, body: [body] };
};
