export type StatVariant = 'tile' | 'hairline';

export const attachesToFigure = (unit: string): boolean => unit === '%';

const COLUMNS = {
  3: 'gl-grid-cols-1 md:gl-grid-cols-3',
  4: 'gl-grid-cols-2 md:gl-grid-cols-4',
  5: 'gl-grid-cols-2 md:gl-grid-cols-5',
  7: 'gl-grid-cols-2 md:gl-grid-cols-4 lg:gl-grid-cols-7',
} as const;

export const statGridClasses = (columns: keyof typeof COLUMNS, variant: StatVariant = 'tile'): string =>
  `gl-grid ${variant === 'hairline' ? 'hairline-grid' : 'gl-gap-5'} ${COLUMNS[columns]}`;

export const statClasses = (variant: StatVariant) =>
  variant === 'hairline'
    ? {
        cell: 'hairline-cell gl-p-5 gl-min-w-0',
        title: 'game-eyebrow gl-mb-3 gl-text-subtle',
        figure:
          'game-figure gl-flex gl-flex-wrap gl-items-baseline gl-text-size-h-display gl-leading-36 gl-text-strong',
      }
    : {
        cell: '',
        title: 'tile-label gl-mb-4 gl-text-subtle',
        figure: 'tile-figure gl-flex gl-flex-wrap gl-items-baseline gl-text-strong',
      };
