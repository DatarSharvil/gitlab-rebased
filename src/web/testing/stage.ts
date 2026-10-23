import type { CellTarget, FrameStage, StageGeometry } from '../index/stage';
import { settledCells, stageMotion } from '../index/stageTween';

export const placed = ({ place }: Pick<FrameStage, 'place'>, action = 1, time?: number): CellTarget[] => {
  const out: CellTarget[] = [];
  place(action, out, time);
  return out;
};

export const landed = (stage: FrameStage | undefined, geometry: StageGeometry) =>
  stageMotion([stage], [settledCells(stage)], 0, 1, geometry, true).landings[0];
