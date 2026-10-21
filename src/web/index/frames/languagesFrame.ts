import { languageName } from '../../figures/languages';
import type { StoryFigures } from '../storyFigures';
import { counted, plural } from './frameCopy';

type TopLanguages = StoryFigures['topLanguages'];

export const languagesFrameCopy = (topLanguages: TopLanguages) => {
  const [leader, ...rest] = topLanguages;
  const figure = leader?.[1] ?? 0;
  const leading = leader ? `${languageName(leader[0])} ${plural(figure, 'file')}` : '';
  return {
    figure,
    statement: leader ? `${leading} changed` : 'files changed',
    runnersUp: rest.map(([extension, count], index) => ({
      rank: index + 2,
      name: languageName(extension),
      files: counted(count, 'file'),
    })),
  };
};
