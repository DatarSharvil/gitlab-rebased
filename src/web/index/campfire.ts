import { HOT, ORANGE, PINK, type Rgb } from './palette';
import { hash2 } from './stageLayouts';

export interface FirePixel {
  x: number;
  y: number;
  colour: Rgb;
  alpha: number;
  ember?: boolean;
}

const STONE: Rgb = [124, 117, 155];
const DARK_STONE: Rgb = [94, 88, 120];
const SHADOW_STONE: Rgb = [71, 66, 94];
const BARK: Rgb = [138, 106, 85];
const LIT_BARK: Rgb = [169, 132, 103];
const CHAR: Rgb = [78, 56, 45];
const FLAME = [2, 4, 6, 8, 6, 4, 2];
const EMBERS = 6;
const EMBER_RISE = 17;
export const FIRE_ROWS = Math.max(...FLAME) + 4;

export const campfirePixels = (time: number, still: boolean): FirePixel[] => {
  const tick = still ? 0 : Math.floor(time * 9);
  const pixels: FirePixel[] = [];
  const put = (x: number, y: number, colour: Rgb, alpha = 1, ember = false) =>
    pixels.push({ x, y, colour, alpha, ...(ember ? { ember } : {}) });
  const run = (from: number, to: number, y: number, colour: Rgb) => {
    for (let x = from; x <= to; x++) put(x, y, colour);
  };
  for (const x of [-6, -5, 5, 6]) put(x, -1, x % 2 ? STONE : DARK_STONE);
  put(-5, -2, SHADOW_STONE);
  put(5, -2, SHADOW_STONE);
  run(-4, 4, 0, CHAR);
  run(-4, -1, -1, BARK);
  run(1, 4, -1, BARK);
  run(-2, 2, -2, BARK);
  put(-4, -1, LIT_BARK);
  put(2, -2, LIT_BARK);
  const lean = still ? 0 : Math.floor(hash2(7, tick >> 1) * 3) - 1;
  FLAME.forEach((base, column) => {
    const x = column - 3;
    const flare = !still && x === 0 && hash2(4, tick) > 0.55 ? 1 : 0;
    const height = still ? base : Math.max(2, base + Math.floor(hash2(x + 9, tick) * 3) - 1 + flare);
    for (let row = 0; row < height; row++) {
      const up = row / height;
      const colour = up < 0.3 && Math.abs(x) <= 1 ? HOT : up < 0.72 ? ORANGE : PINK;
      put(x + (row >= height - 2 ? lean : 0), -3 - row, colour);
    }
  });
  if (!still) {
    for (let ember = 0; ember < EMBERS; ember++) {
      const drift = time / 1.25 + ember * 0.17;
      const rise = drift % 1;
      const seed = Math.floor(drift);
      const x = Math.floor(hash2(ember, seed) * 9) - 4 + Math.round(Math.sin(rise * 7 + ember) * 1.4);
      put(x, Math.round(-9 - rise * EMBER_RISE), ember % 2 ? HOT : ORANGE, 1 - rise, true);
    }
  }
  return pixels;
};
