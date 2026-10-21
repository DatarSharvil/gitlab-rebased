import type { FrameBlocks } from '../blockLayer';
import { counted, gridLabel, plural } from './frameCopy';

export const collaboratorsFrameCopy = (uniqueCollaborators: number) => {
  return {
    unit: `amazing ${plural(uniqueCollaborators, 'developer')}`,
    cheer: uniqueCollaborators > 0 ? 'Through code reviews, commits, and teamwork! 🤝' : null,
  };
};

export const collaboratorsBlocks = ({ uniqueCollaborators }: { uniqueCollaborators: number }): FrameBlocks => ({
  value: uniqueCollaborators,
  label: gridLabel(`${counted(uniqueCollaborators, 'developer')} you collaborated with`),
});
