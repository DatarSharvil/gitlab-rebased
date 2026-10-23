import { type FrameStage, type GridPoint, type StageGeometry, smooth, stageGrounded } from './stage';

export const DOT_SIZE = 2;
export const DOT_INK = 'rgba(255,255,255,.12)';

const DRIFT = 1.4;
const COVER_FADE = 0.85;

const wrap = (value: number, period: number) => ((value % period) + period) % period;

export const dotOffset = ({ right, unit }: StageGeometry, x: number, time: number): number =>
  wrap(x - right + time * DRIFT, unit);

export const dotGrid = ({ width, height, right, middle, unit }: StageGeometry, offset: number): GridPoint[] => {
  const dots: GridPoint[] = [];
  const half = DOT_SIZE / 2;
  for (let row = Math.floor(-middle / unit); row <= Math.ceil((height - middle) / unit); row++) {
    for (
      let column = Math.floor((-unit - right) / unit);
      column <= Math.ceil((width + unit - right) / unit);
      column++
    ) {
      dots.push({ x: right + column * unit + offset - half, y: middle + row * unit - half });
    }
  }
  return dots;
};

export const dotGridLevel = (stages: readonly (FrameStage | undefined)[], frame: number, progress = 0): number => {
  if (stageGrounded(stages[frame])) return 0;
  return stageGrounded(stages[frame - 1]) ? smooth(progress / COVER_FADE) : 1;
};
