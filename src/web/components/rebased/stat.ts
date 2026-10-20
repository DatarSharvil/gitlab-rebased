export const STAT_TITLE = 'gl-text-base gl-leading-20 gl-text-subtle';

export const STAT_VALUE =
  'gl-mt-3 gl-flex gl-justify-center gl-items-baseline gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong';

export const STAT_UNIT = 'gl-ml-2 gl-text-base gl-leading-20 gl-font-normal gl-text-subtle';

export const attachesToFigure = (unit: string): boolean => unit === '%';

export const STAT_DESCRIPTION = 'gl-text-base gl-leading-20 gl-text-subtle';

export const STAT_COUNT_UP_SECONDS = 2;

// countup.js groups thousands with ',' and marks decimals with '.' whatever the locale.
export const statFigure = (value: number, decimalPlaces: number): string =>
  value.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces });

const COLUMNS = { 3: 'gl-grid-cols-1 md:gl-grid-cols-3', 4: 'gl-grid-cols-2 md:gl-grid-cols-4' } as const;

export const statGridClasses = (columns: keyof typeof COLUMNS): string => `gl-grid gl-gap-5 ${COLUMNS[columns]}`;
