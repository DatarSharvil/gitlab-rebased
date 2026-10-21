export const COUNTED_BY = 0.3;

const clamp = (progress: number) => Math.min(Math.max(progress, 0), 1);

export const figureAt = (value: number, progress: number): number =>
  Math.round(value * Math.min(clamp(progress) / COUNTED_BY, 1));

export const formatFigure = (value: number): string => value.toLocaleString('en-US');

const DIGIT_WIDTH = 0.575;
const SEPARATOR_WIDTH = 0.2;

export const figureWidth = (value: number): number =>
  [...formatFigure(value)].reduce((width, character) => width + (character === ',' ? SEPARATOR_WIDTH : DIGIT_WIDTH), 0);

export const shownProgress = (progress: number, reducedMotion: boolean): number =>
  reducedMotion ? 1 : clamp(progress);
