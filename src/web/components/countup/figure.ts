export const countUpFigure = (value: number, decimalPlaces: number): string =>
  value.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces });
