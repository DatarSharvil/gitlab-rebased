import { formatFigure } from './FrameFigure/frameFigure';

export const plural = (count: number, singular: string, many = `${singular}s`): string =>
  Math.abs(count) === 1 ? singular : many;

export const counted = (count: number, singular: string, many?: string): string =>
  `${formatFigure(count)} ${plural(count, singular, many)}`;
