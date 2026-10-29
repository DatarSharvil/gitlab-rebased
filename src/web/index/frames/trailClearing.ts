import { CANDLE, STONE, TANUKI_ORANGE } from '../palette';
import { ROAD_LEVEL } from '../road';
import { ART, type ArtPixel, checked, type StageMark } from '../stage';

const LANTERN_GLOW = { reach: 5, alpha: 0.4, flicker: 0.12, pace: 4.1 } as const;

const FENCE = { posts: [-42, -28, -14, 14, 28], top: -7, bottom: 6 } as const;
const LADDER = { left: 37, right: 42, top: -13, bottom: 6, rung: 3 } as const;
export const CLEARING = { left: -47, right: 47, top: -50, bottom: 9, band: 2, gap: 4 } as const;

const postPixels = (x: number): ArtPixel[] => {
  const pixels: ArtPixel[] = [];
  for (let y = FENCE.top; y <= FENCE.bottom; y++) {
    pixels.push({ x, y, colour: STONE.face }, { x: x + 1, y, colour: STONE.shade });
  }
  for (let column = x - 1; column <= x + 2; column++) {
    pixels.push({ x: column, y: FENCE.top, colour: STONE.cap }, { x: column, y: FENCE.bottom, colour: STONE.shade });
  }
  return pixels;
};

const lanternPosts = () => FENCE.posts.filter((_, index) => index % 2 === 0);

const lanternPixels = (x: number): ArtPixel[] => [
  { x: x + 2, y: FENCE.top + 1, colour: CANDLE },
  { x: x + 2, y: FENCE.top + 2, colour: TANUKI_ORANGE },
];

export const ladderPixels = (): ArtPixel[] => {
  const pixels: ArtPixel[] = [];
  for (let y = LADDER.top; y <= LADDER.bottom; y++) {
    pixels.push({ x: LADDER.left, y, colour: STONE.face }, { x: LADDER.right, y, colour: STONE.shade });
    if ((y - LADDER.top) % LADDER.rung === 0) {
      for (let x = LADDER.left + 1; x < LADDER.right; x++) pixels.push({ x, y, colour: STONE.cap });
    }
  }
  return pixels;
};

export const fencePixels = (): ArtPixel[] => [
  ...FENCE.posts.flatMap(postPixels),
  ...lanternPosts().flatMap(lanternPixels),
  ...ladderPixels(),
];

const inRim = (x: number, y: number) => {
  const side = x < CLEARING.left + CLEARING.band || x > CLEARING.right - CLEARING.band;
  const end = y < CLEARING.top + CLEARING.band || y > CLEARING.bottom - CLEARING.band;
  if (side && Math.abs(y) <= CLEARING.gap) return false;
  return side || end;
};

export const rimPixels = (): ArtPixel[] => {
  const pixels: ArtPixel[] = [];
  for (let y = CLEARING.top; y <= CLEARING.bottom; y++) {
    for (let x = CLEARING.left; x <= CLEARING.right; x++) {
      if (checked(x, y) && inRim(x, y)) pixels.push({ x, y, colour: STONE.deep });
    }
  }
  return pixels;
};

const glowAlpha = (time: number, index: number) =>
  time
    ? LANTERN_GLOW.alpha + LANTERN_GLOW.flicker * Math.sin(time * LANTERN_GLOW.pace + index * 2.3)
    : LANTERN_GLOW.alpha;

export const lanternGlows = (time: number, alpha: number): StageMark[] =>
  lanternPosts().map((x, index) => ({
    kind: 'glow',
    x: (x + 2.5) * ART,
    y: ROAD_LEVEL + (FENCE.top + 2) * ART,
    reach: LANTERN_GLOW.reach,
    colour: TANUKI_ORANGE,
    alpha: alpha * glowAlpha(time, index),
  }));
