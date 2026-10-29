import type { Backdrop } from './backdrop';
import {
  clamp,
  type FrameStage,
  STAGE_HALF,
  type StageGeometry,
  type StageSide,
  smooth,
  stageClears,
  stageGrounded,
} from './stage';
import { headOnScreen, type StageMotion } from './stageTween';

export interface Light {
  x: number;
  y: number;
  rx: number;
  ry: number;
  strength: number;
  warm: boolean;
}

export interface Fog {
  level: number;
  lights: Light[];
  through: number;
  from?: Backdrop;
  to?: Backdrop;
  blend: number;
  step: number;
}

const ROOM = { wide: { x: 1.5, y: 1.3 }, narrow: { x: 1.25, y: 1.5 } };
const LANTERN = 4.6;
const THROUGH = 0.14;
const COVER_FADE = 0.85;
const CLOSING = 0.6;
export const STEP = 24;

const sideX = (geometry: StageGeometry, side: StageSide) => (side === 'left' ? geometry.left : geometry.right);

const room = (geometry: StageGeometry, side: StageSide | undefined, strength: number): Light => {
  if (!side) {
    const { width, height } = geometry;
    return { x: width / 2, y: height / 2, rx: width, ry: height, strength, warm: false };
  }
  const half = geometry.unit * STAGE_HALF;
  const shape = geometry.mobile ? ROOM.narrow : ROOM.wide;
  return {
    x: sideX(geometry, side),
    y: geometry.middle,
    rx: half * shape.x,
    ry: half * shape.y,
    strength,
    warm: false,
  };
};

const lantern = (geometry: StageGeometry, motion: StageMotion): Light | undefined => {
  const { head } = motion;
  const at = headOnScreen(motion, geometry);
  if (!head || !at || head.alpha < 0.01) return undefined;
  const radius = geometry.unit * LANTERN;
  return {
    ...at,
    rx: radius,
    ry: radius,
    strength: 0.9 * head.alpha,
    warm: true,
  };
};

const levelOf = (current: FrameStage | undefined, previous: FrameStage | undefined, progress: number, hop: number) => {
  if (stageGrounded(current)) return 0;
  if (stageClears(current)) return 1 - smooth(hop);
  if (stageGrounded(previous)) return smooth(progress / COVER_FADE);
  return 1;
};

export const fogOf = (
  stages: readonly (FrameStage | undefined)[],
  frame: number,
  progress: number,
  geometry: StageGeometry,
  motion: StageMotion,
): Fog => {
  const current = stages[frame];
  const previous = stages[frame - 1];
  const { hop, arrive } = motion.phases;
  const level = levelOf(current, previous, progress, hop);
  const from = previous?.backdrop;
  const to = current?.backdrop ?? from;
  const lights: Light[] = [];
  if (previous?.backdrop) {
    const closing = 1 - smooth(hop / CLOSING);
    if (closing > 0.01) lights.push(room(geometry, previous.side, closing));
  }
  if (current?.backdrop) {
    const opening = smooth(arrive);
    if (opening > 0.01) lights.push(room(geometry, current.side, opening));
  }
  const carried = lantern(geometry, motion);
  if (carried) lights.push(carried);
  return {
    level,
    lights,
    through: THROUGH,
    from,
    to,
    blend: from === to ? 1 : smooth(hop),
    step: (Math.max(0, frame - 1) + smooth(hop)) * STEP,
  };
};

export const lightAt = (lights: readonly Light[], x: number, y: number): { level: number; warm: number } => {
  let level = 0;
  let warm = 0;
  for (const light of lights) {
    const d = Math.hypot((x - light.x) / light.rx, (y - light.y) / light.ry);
    if (d >= 1) continue;
    const lit = smooth((1 - d) / 0.45) * light.strength;
    if (light.warm) warm = Math.max(warm, lit);
    level = Math.max(level, lit);
  }
  return { level: clamp(level), warm: clamp(warm) };
};
