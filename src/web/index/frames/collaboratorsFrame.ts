import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

export const collaboratorsFrameCopy = (uniqueCollaborators: number) => {
  const developers = plural(uniqueCollaborators, 'developer');
  return {
    unit: `amazing ${developers}`,
    visualisationLabel: gridLabel(`${formatFigure(uniqueCollaborators)} ${developers} you collaborated with`),
  };
};
