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

const MARGIN = 8;

export const bandHeight = (caption: Box, clear: readonly Box[]): number | undefined => {
  const reached = clear.filter(
    (box) =>
      box.left < caption.right + MARGIN &&
      box.right + MARGIN > caption.left &&
      box.top < caption.bottom + MARGIN &&
      box.bottom > caption.top,
  );
  if (reached.length === 0) return undefined;
  return Math.max(0, Math.floor(Math.min(...reached.map(({ top }) => top)) - MARGIN - caption.top));
};
