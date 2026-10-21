import { clampProgress } from './frameProgress';

export const GRID_SIDE = 10;

export const GRID_CELLS = GRID_SIDE * GRID_SIDE;

const FULL_GRID = 1_000_000;

const cellsFor = (value: number): number => {
  if (value === 0) return 0;
  const share = Math.log10(1 + Math.abs(value)) / Math.log10(1 + FULL_GRID);
  return Math.min(Math.max(Math.floor(GRID_CELLS * share), 1), GRID_CELLS);
};

export const litCells = (value: number, progress: number): number =>
  Math.round(cellsFor(value) * clampProgress(progress));
