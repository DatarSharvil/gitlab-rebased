import type { CellTarget, FrameStage } from '../index/stage';

export const placed = ({ place }: Pick<FrameStage, 'place'>, action = 1, time?: number): CellTarget[] => {
  const out: CellTarget[] = [];
  place(action, out, time);
  return out;
};
