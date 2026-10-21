import { CAPABILITY_LABELS, type RunCapabilities } from '~/shared/capabilities';
import { languageName } from '../../figures/languages';
import type { StoryFigures } from '../storyFigures';
import { formatFigure } from './frameFigure';

type TopLanguages = StoryFigures['topLanguages'];

const files = (count: number) => (count === 1 ? 'file' : 'files');

export const languagesFrameCopy = (topLanguages: TopLanguages) => {
  const [leader, ...rest] = topLanguages;
  const figure = leader?.[1] ?? 0;
  const leading = leader ? `${languageName(leader[0])} ${files(figure)}` : '';
  return {
    figure,
    statement: leader ? `${leading} changed` : 'files changed',
    visualisationLabel: leader
      ? `A grid lit in proportion to ${formatFigure(figure)} ${leading}`
      : 'An empty grid: no files changed',
    runnersUp: rest.map(([extension, count], index) => ({
      rank: index + 2,
      name: languageName(extension),
      files: `${formatFigure(count)} ${files(count)}`,
    })),
  };
};

export const languagesVisualisation = (
  topLanguages: TopLanguages,
  { diffStats }: Pick<RunCapabilities, 'diffStats'>,
): { value: number; visualisationLabel: string } => {
  if (!diffStats) {
    return {
      value: 0,
      visualisationLabel: `An empty grid: this report does not include ${CAPABILITY_LABELS.diffStats}`,
    };
  }
  const { figure, visualisationLabel } = languagesFrameCopy(topLanguages);
  return { value: figure, visualisationLabel };
};
