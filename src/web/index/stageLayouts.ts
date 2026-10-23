import { COOL, mix, PEACH } from './palette';
import type { CellTarget, FrameStage, GridPoint } from './stage';

export const rng = (seed: number) => {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const hash2 = (x: number, y: number): number => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export const radialSort = <P extends GridPoint>(points: P[]): P[] =>
  points.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y) || Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));

const DISC_RADIUS = 13;

const DISC = (() => {
  const draw = rng(4);
  const points: (GridPoint & { key: number })[] = [];
  for (let y = -DISC_RADIUS; y <= DISC_RADIUS; y++) {
    for (let x = -DISC_RADIUS; x <= DISC_RADIUS; x++) {
      const radius = Math.hypot(x, y);
      if (radius <= DISC_RADIUS) points.push({ x, y, key: radius + (draw() - 0.5) * 1.1 });
    }
  }
  return points.sort((a, b) => a.key - b.key);
})();

export const placeAll =
  (targets: readonly CellTarget[]) =>
  (_action: number, out: CellTarget[]): void => {
    out.length = targets.length;
    targets.forEach((target, index) => {
      out[index] = Object.assign(out[index] ?? { ...target }, target);
    });
  };

export const discLayout = (count: number): FrameStage['place'] =>
  placeAll(
    radialSort(DISC.slice(0, count).map(({ x, y }) => ({ x, y }))).map(({ x, y }, index, points) => ({
      x,
      y,
      scale: 1,
      alpha: 1,
      colour: mix(COOL, PEACH, points.length > 1 ? index / (points.length - 1) : 0),
    })),
  );
