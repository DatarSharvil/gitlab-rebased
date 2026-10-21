export const COUNTED_BY = 0.3;

const clamp = (progress: number) => Math.min(Math.max(progress, 0), 1);

export const entered = (progress: number): number => Math.min(clamp(progress) / COUNTED_BY, 1);

export const figureAt = (value: number, progress: number): number => Math.round(value * entered(progress));

export const formatFigure = (value: number): string => value.toLocaleString('en-US');

const DIGIT_WIDTH = 0.575;
const SEPARATOR_WIDTH = 0.2;

export const figureWidth = (value: number): number =>
  [...formatFigure(value)].reduce((width, character) => width + (character === ',' ? SEPARATOR_WIDTH : DIGIT_WIDTH), 0);

export const shownProgress = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : clamp(progress);

export const GRID_SIDE = 10;

export const GRID_CELLS = GRID_SIDE * GRID_SIDE;

const FULL_GRID = 1_000_000;

const cellsFor = (value: number): number => {
  if (value === 0) return 0;
  const share = Math.log10(1 + Math.abs(value)) / Math.log10(1 + FULL_GRID);
  return Math.min(Math.max(Math.floor(GRID_CELLS * share), 1), GRID_CELLS);
};

export const litCells = (value: number, progress: number): number => Math.round(cellsFor(value) * clamp(progress));
