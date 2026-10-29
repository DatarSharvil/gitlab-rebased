import { type Backdrop, backdropInk, backdropTile } from './backdrop';
import { fogOf, lightAt } from './fog';
import { backdropPixel, backdropShift } from './fogLayers';
import {
  doneOf,
  type Gathering,
  inkOf,
  inkStops,
  LONGEST_STEP,
  meterClock,
  meterHead,
  showsARun,
  storyRun,
} from './meter';
import type { Rgb } from './palette';
import { clamp, type GridPoint, lerp, type StageGeometry, smooth, stageClears } from './stage';
import { hash2 } from './stageLayouts';
import { headOnScreen, openingScene, type StageMotion, walkedTo } from './stageTween';
import type { StoryScene } from './storyPainter';

const POINTS_PER_SET = { wide: 14, narrow: 9 };
export const TRAVEL = 1.6;
const STAGGER = 0.8;
const ENTRANCE = 0.3;
const GLIDE = 0.06;
const DIMS = 0.05;
const SEEN = 0.45;
const TWINKLING = 0.3;
const EYEBROW = { wide: { right: 80, middle: 65 }, narrow: { right: 24, middle: 41 } };

interface Top extends GridPoint {
  id: number;
}

interface Rising {
  from: GridPoint;
  since: number;
}

export interface Burst {
  ink: Rgb;
  points: readonly Rising[];
}

export interface Head extends GridPoint {
  ring: boolean;
}

export interface Lit {
  drift: number;
  motion: StageMotion;
  head: Head | undefined;
  twinkles: readonly Top[];
  bursts: readonly Burst[];
  copyOnLeft: number;
  dim: number;
}

const tops = new Map<Backdrop, readonly (readonly [number, number])[]>();

const topsOf = (backdrop: Backdrop) => {
  const tile = backdropTile(backdrop);
  const at = (x: number, y: number) => backdropInk(tile, x, y) !== undefined;
  const found =
    tops.get(backdrop) ??
    Array.from(
      { length: tile.size * tile.size },
      (_, index) => [index % tile.size, Math.floor(index / tile.size)] as const,
    ).filter(([x, y]) => at(x, y) && !at(x, y - 1) && !at(x - 1, y) && !at(x + 1, y));
  tops.set(backdrop, found);
  return found;
};

const topsSeen = (
  { stages, frame, progress, still }: StoryScene,
  geometry: StageGeometry,
  motion: StageMotion,
  drift: number,
  above: number,
) => {
  const fog = fogOf(stages, frame, progress, geometry, motion);
  const backdrop = fog.to ?? 'forest';
  const shift = backdropShift(fog.step, drift, still);
  const pixel = backdropPixel(geometry);
  const { size } = backdropTile(backdrop);
  const columns = Math.ceil(geometry.width / pixel);
  const rows = Math.floor(above / pixel);
  const seen: Top[] = [];
  for (const [left, top] of topsOf(backdrop)) {
    for (let column = (((left - shift) % size) + size) % size; column < columns; column += size) {
      for (let row = top; row < rows; row += size) {
        const mark = { x: (column + 0.5) * pixel, y: (row + 0.5) * pixel, id: row * size + left };
        if (lightAt(fog.lights, mark.x, mark.y).level >= SEEN) seen.push(mark);
      }
    }
  }
  return seen;
};

const besideEyebrow = ({ width, mobile }: StageGeometry): GridPoint => {
  const { right, middle } = EYEBROW[mobile ? 'narrow' : 'wide'];
  return { x: width - right / 2, y: middle };
};

const storyHead = (scene: StoryScene, geometry: StageGeometry, motion: StageMotion): GridPoint | undefined => {
  const road = headOnScreen(motion, geometry);
  if (!stageClears(scene.stages[scene.frame])) return road;
  const spot = besideEyebrow(geometry);
  if (!road) return spot;
  const leaving = smooth(motion.phases.hop);
  return { x: lerp(road.x, spot.x, leaving), y: lerp(road.y, spot.y, leaving) };
};

const copyShareOnLeft = ({ left, right, mobile }: StageGeometry, { x }: StageMotion): number =>
  mobile ? 1 : clamp((x - left) / (right - left));

export const sceneLights = () => {
  const clock = meterClock();
  let drift = 0;
  let last: number | undefined;
  let glided: number | undefined;
  let dim = 0;
  let landed: number | undefined;
  let bursts: Burst[] = [];

  const meter = (run: Gathering, geometry: StageGeometry, motion: StageMotion, step: number) => {
    const target = meterHead(geometry, run);
    glided = target === undefined || glided === undefined ? target : lerp(glided, target, step);
    const { walk } = motion;
    if (glided === undefined || !walk) return { motion, head: undefined };
    const world = (x: number) => walk.camera + (x - motion.x) / geometry.unit;
    const stops = inkStops(geometry, run).map(({ x, ink, lit }) => ({ at: world(x), ink, lit }));
    const walked = walkedTo(motion, world(glided), stops);
    return { motion: walked, head: headOnScreen(walked, geometry) };
  };

  return (scene: StoryScene, geometry: StageGeometry, opened: StageMotion): Lit => {
    const { stages, frame, time, still, gathering } = scene;
    const run = gathering ?? storyRun(stages, frame);
    const before = { drift, time: last ?? time };
    drift = clock(time, run);
    last = time;
    const eased = (rate: number, passed: number) =>
      still ? 1 : 1 - (1 - rate) ** (Math.min(passed, LONGEST_STEP) * 60);
    dim = gathering ? lerp(dim, showsARun(run) ? 1 : 0, eased(DIMS, time - before.time)) : 0;
    const placed = gathering
      ? meter(run, geometry, opened, eased(GLIDE, drift - before.drift))
      : { motion: opened, head: storyHead(scene, geometry, opened) };
    const { motion, head: at } = placed;
    const lit = { drift, motion, copyOnLeft: copyShareOnLeft(geometry, motion), dim };
    if (!at || !showsARun(run)) return { ...lit, head: undefined, twinkles: [], bursts: [] };

    const done = doneOf(run);
    if (landed === undefined || done < landed) {
      landed = done;
      bursts = [];
    }
    const twinkling = run.kind === 'queued' && (!still || gathering !== undefined);
    const firing = landed < done && !still;
    const tops = twinkling || firing ? topsSeen(openingScene(scene), geometry, motion, drift, at.y) : [];
    for (let set = landed; set < done && firing; set++) {
      const points: Rising[] = [];
      for (let point = 0; point < POINTS_PER_SET[geometry.mobile ? 'narrow' : 'wide']; point++) {
        const from = tops[Math.floor(hash2(set * 97 + point, 13) * tops.length)];
        if (from) points.push({ from, since: drift + (set - landed) * ENTRANCE + hash2(set, point * 7) * STAGGER });
      }
      bursts.push({ ink: inkOf(set, run.of), points });
    }
    landed = done;
    bursts = bursts.filter(({ points }) => points.some(({ since }) => drift - since < TRAVEL));
    return {
      ...lit,
      head: { ...at, ring: run.kind === 'whole' },
      twinkles: twinkling ? tops.filter(({ id }) => hash2(id, 29) < TWINKLING) : [],
      bursts,
    };
  };
};
