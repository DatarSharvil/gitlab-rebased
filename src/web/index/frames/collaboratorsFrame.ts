import { formatFigure } from './frameFigure';

export const collaboratorsFrameCopy = (uniqueCollaborators: number) => {
  const developers = uniqueCollaborators === 1 ? 'developer' : 'developers';
  return {
    unit: `amazing ${developers}`,
    visualisationLabel: `A grid lit in proportion to ${formatFigure(uniqueCollaborators)} ${developers} you collaborated with`,
  };
};
