export const attachesToFigure = (unit: string): boolean => unit === '%';

const COLUMNS = {
  3: 'gl-grid-cols-1 md:gl-grid-cols-3',
  4: 'gl-grid-cols-2 md:gl-grid-cols-4',
  5: 'gl-grid-cols-2 md:gl-grid-cols-5',
  7: 'gl-grid-cols-2 md:gl-grid-cols-4 lg:gl-grid-cols-7',
} as const;

export const statGridClasses = (columns: keyof typeof COLUMNS): string => `gl-grid gl-gap-5 ${COLUMNS[columns]}`;
