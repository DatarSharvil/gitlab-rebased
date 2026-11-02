import type { StoryFigures } from '../storyFigures';
import { campName } from './campFrame';
import type { FrameCopyText } from './frameCopy';

const NAMED_NEARBY = 2;

const listed = (items: readonly string[]): string =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : (items[0] ?? '');

export const gardenCopy = ({ projectMerges }: Pick<StoryFigures, 'projectMerges'>): FrameCopyText => {
  if (!projectMerges.length) {
    return {
      headline: ['Your garden is ', { figure: 'still to grow', key: true }, '.'],
      body: [['Each project beyond your camp will be a flower.']],
    };
  }
  const [tallest, ...nearby] = projectMerges.slice(1);
  if (!tallest) {
    return {
      headline: ['Your work grew in ', { figure: 'one place', key: true }, '.'],
      body: [['Every change bloomed at camp.']],
    };
  }
  const name = { figure: campName(tallest.name) };
  if (!nearby.length) {
    return {
      headline: ['Beyond camp, your work took root in ', { figure: 'one more', key: true }, ' project.'],
      body: [['Alongside your camp grew ', name, '.']],
    };
  }
  const named = nearby.flatMap(({ name }) => (name ? [name] : [])).slice(0, NAMED_NEARBY);
  const more = nearby.length - named.length;
  return {
    headline: ['Beyond camp, your work took root in ', { figure: nearby.length + 1, key: true }, ' more projects.'],
    body: [
      ['The tallest was ', name, `, with ${listed([...named, ...(more ? [`${more} more`] : [])])} spreading nearby.`],
    ],
  };
};
