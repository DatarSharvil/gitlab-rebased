export interface FigureOptions extends Pick<Intl.NumberFormatOptions, 'signDisplay'> {
  decimalPlaces?: number;
}

export const formatFigure = (value: number, { decimalPlaces, ...options }: FigureOptions = {}): string =>
  value.toLocaleString('en-US', {
    ...options,
    ...(decimalPlaces === undefined
      ? {}
      : { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces }),
  });
