import { entered } from '../frameProgress';

export const figureAt = (value: number, progress: number): number => Math.round(value * entered(progress));

export const formatFigure = (value: number): string => value.toLocaleString('en-US');

const DIGIT_WIDTH = 0.575;
const SEPARATOR_WIDTH = 0.2;

export const figureWidth = (value: number): number =>
  [...formatFigure(value)].reduce((width, character) => width + (character === ',' ? SEPARATOR_WIDTH : DIGIT_WIDTH), 0);
