import type { ProjectMerges } from '../storyFigures';
import { capitalised, counted, type FrameCopyText, inWords } from './frameCopy';

const worlds = (count: number): string =>
  count === 1
    ? ' project. One small world, a little brighter for your having been there.'
    : ` projects. ${capitalised(inWords(count))} small worlds, each a little brighter for your having been there.`;

export const reachFrameCopy = (projectMerges: readonly ProjectMerges[]): FrameCopyText => {
  const count = projectMerges.length;
  const [top] = projectMerges;
  if (!top) return { headline: 'Your projects are still ahead.', body: [] };
  return {
    headline: count === 1 ? 'You went deep.' : 'You went wide.',
    body: [[{ figure: count, key: true }, worlds(count)]],
    caption: [
      ['projects', count],
      ['top_project', top.name ? `${top.name}, ${counted(top.merged, 'MR')}` : undefined],
    ],
  };
};
