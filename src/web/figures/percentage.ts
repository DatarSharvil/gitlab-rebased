// A reader's filter can empty any population a page divides over, and an unguarded division puts NaN there.
export const percentageOf = (part: number, whole: number): number => (whole === 0 ? 0 : (part / whole) * 100);
