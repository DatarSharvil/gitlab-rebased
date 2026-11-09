export const formatFigure = (value: number, options?: Intl.NumberFormatOptions): string =>
  value.toLocaleString('en-US', options);

const LARGEST_DECADE = 1e15;

const unitsUpTo = function* (quarter: boolean) {
  for (let decade = 1; decade <= LARGEST_DECADE; decade *= 10) {
    yield decade;
    yield 2 * decade;
    if (quarter && decade === 10) yield 25;
    yield 5 * decade;
  }
};

export const roundUnit = (count: number, most: number, { quarter = false }: { quarter?: boolean } = {}): number => {
  let unit = 1;
  for (unit of unitsUpTo(quarter)) if (Math.ceil(count / unit) <= most) return unit;
  return unit;
};
