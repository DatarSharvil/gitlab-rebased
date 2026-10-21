import type { FrameBlocks } from '../blockLayer';
import { gridLabel, plural } from './frameCopy';
import { formatFigure } from './frameFigure';

export const collaboratorsFrameCopy = (uniqueCollaborators: number) => {
  return {
    unit: `amazing ${plural(uniqueCollaborators, 'developer')}`,
    cheer: uniqueCollaborators > 0 ? 'Through code reviews, commits, and teamwork! 🤝' : null,
  };
};

export const collaboratorsBlocks = ({ uniqueCollaborators }: { uniqueCollaborators: number }): FrameBlocks => ({
  value: uniqueCollaborators,
  label: gridLabel(
    `${formatFigure(uniqueCollaborators)} ${plural(uniqueCollaborators, 'developer')} you collaborated with`,
  ),
});
