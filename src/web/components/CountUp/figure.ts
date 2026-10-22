// countup.js groups thousands with ',' and marks decimals with '.' whatever the locale.
export const countUpFigure = (value: number, decimalPlaces: number): string =>
  value.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces });
