/**
 * One part of a whole, out of a hundred, and nothing when there is no whole: a project filter can
 * empty any population the code page divides over, and an unguarded division puts NaN where the
 * figure goes. Unrounded, so a caller ranks on the number and rounds only to print it.
 */
export const percentageOf = (part: number, whole: number): number => (whole === 0 ? 0 : (part / whole) * 100);
