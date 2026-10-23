import type { Archetype } from '../archetype';
import type { FrameCopyText } from './frameCopy';

export const yourMarkCopy = ({ archetype, cells }: { archetype: Archetype | null; cells: number }): FrameCopyText => ({
  headline: 'You left an imprint.',
  body: [
    ['You’re the ', { figure: archetype?.title.replace(/^The /, ''), key: true }, '.'],
    ['Every year leaves a ring, and no two are alike.'],
    [cells > 0 ? 'This one is yours, and it’s a good one.' : 'This one has no merged work in it yet.'],
  ],
  fact: 'A tree records each year in a ring. A wide ring means a good year.',
  caption: [
    ['archetype', archetype?.key],
    ['cells', cells],
  ],
});
