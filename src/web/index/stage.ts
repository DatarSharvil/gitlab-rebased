export interface GridPoint {
  x: number;
  y: number;
}

export type StageSide = 'left' | 'right';

export const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;
