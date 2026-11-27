import type { Box } from './toastPlacement';

const GAP = 6;

const meets = (a: Box, b: Box) =>
  a.right > a.left &&
  a.bottom > a.top &&
  a.left < b.right + GAP &&
  a.right + GAP > b.left &&
  a.top < b.bottom + GAP &&
  a.bottom + GAP > b.top;

export const shownLines = (lines: readonly Box[], clear: readonly Box[]): number => {
  const first = lines.findIndex((line) => clear.some((box) => meets(line, box)));
  return first < 0 ? lines.length : first;
};
