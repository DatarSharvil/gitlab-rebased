import { CAPABILITY_LABELS, type Capability } from '~/shared/capabilities';
import { formatFigure } from './frameFigure';

export const plural = (count: number, singular: string, many = `${singular}s`): string =>
  Math.abs(count) === 1 ? singular : many;

export const counted = (count: number, singular: string, many?: string): string =>
  `${formatFigure(count)} ${plural(count, singular, many)}`;

export const gridLabel = (illustrated: string): string => `A grid lit in proportion to ${illustrated}`;

export const withheldGridLabel = (capability: Capability): string =>
  `An unlit grid: this report does not include ${CAPABILITY_LABELS[capability]}`;
