import { mix, ORANGE, PINK, PURPLE, type Rgb } from './palette';
import { clamp, type GridPoint } from './stage';

const COOLS_BY = 260;
const PINK_AT = 0.38;

export interface RoadPixel extends GridPoint {
  colour: Rgb;
}

export const roadColour = (behind: number): Rgb => {
  const u = clamp(behind / COOLS_BY);
  return u < PINK_AT ? mix(ORANGE, PINK, u / PINK_AT) : mix(PINK, PURPLE, (u - PINK_AT) / (1 - PINK_AT));
};

export const roadPixels = (path: readonly GridPoint[], pixel: number, walked: boolean): RoadPixel[] => {
  const seen = new Set<string>();
  const pixels: RoadPixel[] = [];
  let behind = 0;
  for (let index = path.length - 1; index >= 0; index--) {
    const point = path[index];
    if (!point) continue;
    const next = path[index + 1];
    if (next) behind += Math.hypot(next.x - point.x, next.y - point.y);
    const x = Math.floor(point.x / pixel) * pixel;
    const y = Math.floor(point.y / pixel) * pixel;
    const key = `${x},${y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pixels.push({ x, y, colour: roadColour(walked ? Number.POSITIVE_INFINITY : behind) });
  }
  return pixels;
};
