export const formatFigure = (value: number, options?: Intl.NumberFormatOptions): string =>
  value.toLocaleString('en-US', options);
