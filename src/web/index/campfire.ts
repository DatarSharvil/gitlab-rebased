import { HOT, MUTED_INK, ORANGE, PINK, type Rgb } from './palette';
import { type FrameStage, smooth, stageGrounded } from './stage';
import { hash2 } from './stageLayouts';
import type { stagePhases } from './timeline';

export interface FirePixel {
  x: number;
  y: number;
  colour: Rgb;
  alpha: number;
}

const STONE: Rgb = MUTED_INK;
const DARK_STONE: Rgb = [94, 88, 120];
const BARK: Rgb = [138, 106, 85];
const CHAR: Rgb = [78, 56, 45];
const FLAME = [2, 3, 5, 6, 5, 3, 2];
const EMBERS = 4;
export const FIRE_ROWS = Math.max(...FLAME) + 2;

export const campfireAlpha = (
  stages: readonly (FrameStage | undefined)[],
  frame: number,
  { hop, arrive }: ReturnType<typeof stagePhases>,
): number => {
  const current = stages[frame];
  const previous = stages[frame - 1];
  if (stageGrounded(current) || previous?.scene === 'finale') return 1;
  if (stageGrounded(previous)) return 1 - smooth(hop / 0.5);
  if (current?.scene === 'finale') return smooth((arrive - 0.6) / 0.4);
  return 0;
};

export const campfirePixels = (time: number, still: boolean): FirePixel[] => {
  const tick = still ? 0 : Math.floor(time * 9);
  const pixels: FirePixel[] = [];
  const put = (x: number, y: number, colour: Rgb, alpha = 1) => pixels.push({ x, y, colour, alpha });
  for (const x of [-5, -4, 4, 5]) put(x, 0, x % 2 ? STONE : DARK_STONE);
  for (let x = -3; x <= 3; x++) put(x, 0, CHAR);
  for (const [from, to, y] of [
    [-3, 0, -1],
    [0, 3, -1],
  ] as const) {
    for (let x = from; x <= to; x++) put(x, y, BARK);
  }
  const lean = still ? 0 : Math.floor(hash2(7, tick >> 1) * 3) - 1;
  FLAME.forEach((base, column) => {
    const x = column - 3;
    const height = still ? base : Math.max(2, base + Math.floor(hash2(x + 9, tick) * 3) - 1);
    for (let row = 0; row < height; row++) {
      const up = row / height;
      const colour = up < 0.3 && Math.abs(x) <= 1 ? HOT : up < 0.72 ? ORANGE : PINK;
      put(x + (row >= height - 2 ? lean : 0), -2 - row, colour);
    }
  });
  if (!still) {
    for (let ember = 0; ember < EMBERS; ember++) {
      const rise = (time / 1.25 + ember * 0.27) % 1;
      const seed = Math.floor(time / 1.25 + ember * 0.27);
      const x = Math.floor(hash2(ember, seed) * 7) - 3 + Math.round(Math.sin(rise * 7 + ember) * 1.2);
      put(x, Math.round(-FIRE_ROWS - rise * 6), ember % 2 ? HOT : ORANGE, 1 - rise);
    }
  }
  return pixels;
};
