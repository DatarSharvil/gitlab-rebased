import type { RunCapabilities } from '~/shared/capabilities';
import { languageName } from '../../figures/languages';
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
    visualisationLabel: gridLabel(leader ? `${formatFigure(figure)} ${leading}` : '0 files changed'),
    runnersUp: rest.map(([extension, count], index) => ({
      rank: index + 2,
      name: languageName(extension),
      files: `${formatFigure(count)} ${plural(count, 'file')}`,
    })),
  };
};

export const languagesVisualisation = (
  topLanguages: TopLanguages,
  { diffStats }: Pick<RunCapabilities, 'diffStats'>,
): { value: number; visualisationLabel: string } => {
  if (!diffStats) {
    return { value: 0, visualisationLabel: withheldGridLabel('diffStats') };
  }
  const { figure, visualisationLabel } = languagesFrameCopy(topLanguages);
  return { value: figure, visualisationLabel };
};
