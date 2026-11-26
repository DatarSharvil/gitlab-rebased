import type { Box } from './toastPlacement';

export interface Seen {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Placed {
  left: number;
  top: number;
}

const GAP = 6;
const ROWS = 2;

const meets = (a: Box, b: Box) =>
  a.left < b.right + GAP && a.right + GAP > b.left && a.top < b.bottom + GAP && a.bottom + GAP > b.top;

export const pinnedLabels = (
  labels: readonly Seen[],
  avoid: readonly Box[],
  frame: Pick<Box, 'top' | 'bottom'>,
  runnerX: number,
): Map<string, Placed> => {
  const taken: Box[] = [];
  const placed = new Map<string, Placed>();
  const nearestFirst = [...labels].sort((a, b) => Math.abs(a.x - runnerX) - Math.abs(b.x - runnerX));
  for (const { id, x, y, width, height } of nearestFirst) {
    const left = Math.round(x - width / 2);
    for (let row = 0; row < ROWS; row++) {
      const top = Math.round(y - height - row * (height + GAP));
      const box = { left, right: left + width, top, bottom: top + height };
      if (box.top < frame.top || box.bottom > frame.bottom) continue;
      if ([...avoid, ...taken].some((other) => meets(box, other))) continue;
      taken.push(box);
      placed.set(id, { left, top });
      break;
    }
  }
  return placed;
};
