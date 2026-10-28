import { artPixel, type FrameStage, type GridPoint, lerp, type StageGeometry, smooth, smoother } from './stage';

export const HEARTH_GLOW = 19;

export const HEARTH_RISE = 5;

const COVER = { scale: 3, y: { wide: 0.95, narrow: 0.94 } } as const;
const LANDS_AT = 0.4;

export const hearthFlicker = (time: number): number =>
  time ? 0.82 + 0.13 * Math.sin(time * 5.3) + 0.05 * Math.sin(time * 13.7) : 0.85;

export const hearthLanded = (arrive: number): boolean => arrive >= LANDS_AT;

export interface Hearth extends GridPoint {
  pixel: number;
  spark: number;
  alpha: number;
}

export const hearthOf = (
  stages: readonly (FrameStage | undefined)[],
  frame: number,
  { hop, arrive }: { hop: number; arrive: number },
  geometry: StageGeometry,
  roomX: number,
): Hearth | undefined => {
  if (frame > 1 || stages[0]?.scene !== 'cover') return undefined;
  const pixel = artPixel(geometry);
  const cover = {
    x: geometry.width / 2,
    y: geometry.height * (geometry.mobile ? COVER.y.narrow : COVER.y.wide),
    pixel: pixel * COVER.scale,
  };
  if (frame === 0) return { ...cover, spark: pixel, alpha: 1 };
  const place = stages[1]?.hearth;
  if (place && hearthLanded(arrive)) return undefined;
  const travel = smoother(hop);
  const to = place
    ? { x: roomX + place.x * geometry.unit, y: geometry.middle + place.y * geometry.unit, pixel }
    : { ...cover, y: cover.y + 4 * cover.pixel, pixel };
  return {
    x: lerp(cover.x, to.x, travel),
    y: lerp(cover.y, to.y, travel),
    pixel: Math.max(pixel, Math.round(lerp(cover.pixel, to.pixel, travel))),
    spark: pixel,
    alpha: place ? 1 : 1 - smooth(hop),
  };
};
