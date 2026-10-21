import type { RunCapabilities } from '~/shared/capabilities';
import { languageName } from '../../figures/languages';
import type { FrameBlocks } from '../blockLayer';
import type { StoryFigures } from '../storyFigures';
import { gridLabel, plural, withheldGridLabel } from './frameCopy';
import { formatFigure } from './frameFigure';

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
      files: `${formatFigure(count)} ${plural(count, 'file')}`,
    })),
  };
};

export const languagesBlocks = ({
  topLanguages,
  capabilities,
}: {
  topLanguages: TopLanguages;
  capabilities: Pick<RunCapabilities, 'diffStats'>;
}): FrameBlocks => {
  if (!capabilities.diffStats) return { value: 0, label: withheldGridLabel('diffStats') };
  const [leader] = topLanguages;
  if (!leader) return { value: 0, label: gridLabel('0 files changed') };
  const [extension, files] = leader;
  return {
    value: files,
    label: gridLabel(`${formatFigure(files)} ${languageName(extension)} ${plural(files, 'file')}`),
  };
};
