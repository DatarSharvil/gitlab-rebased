import type { Backdrop } from './backdrop';
import {
  clamp,
  type FrameStage,
  lerp,
  type StageGeometry,
  type StageSide,
  smooth,
  stageClears,
  stageGrounded,
} from './stage';
import type { StageMotion } from './stageTween';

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
  floor: number;
  from?: Backdrop;
  to?: Backdrop;
  blend: number;
  step: number;
}

const STAGE_HALF = 14.2;
const ROOM = { wide: { x: 1.5, y: 1.3 }, narrow: { x: 1.25, y: 1.5 } };
const LANTERN = 4.6;
const THROUGH = 0.14;
const COVER_FADE = 0.85;
const CLOSING = 0.6;
export const STEP = 24;

const sideX = (geometry: StageGeometry, side: StageSide) => (side === 'left' ? geometry.left : geometry.right);

const room = (geometry: StageGeometry, side: StageSide, strength: number, reach = 1): Light => {
  const half = geometry.unit * STAGE_HALF;
  const shape = geometry.mobile ? ROOM.narrow : ROOM.wide;
  return {
    x: sideX(geometry, side),
    y: geometry.middle,
    rx: half * shape.x * reach,
    ry: half * shape.y * reach,
    strength,
    warm: false,
  };
};

const pastTheEdges = ({ width, height, mobile, unit }: StageGeometry) => {
  const shape = mobile ? ROOM.narrow : ROOM.wide;
  return (Math.hypot(width, height) * 1.6) / (unit * STAGE_HALF * Math.min(shape.x, shape.y));
};

const lantern = (geometry: StageGeometry, { x, lead }: StageMotion): Light | undefined => {
  if (!lead || lead.alpha < 0.01) return undefined;
  const radius = geometry.unit * LANTERN;
  return {
    x: x + lead.x * geometry.unit,
    y: geometry.middle + lead.y * geometry.unit,
    rx: radius,
    ry: radius,
    strength: 0.9 * lead.alpha,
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
  const lifting = current?.scene === 'finale' ? smooth(arrive) : 0;
  const lifted = previous?.scene === 'finale';
  const lights: Light[] = [];
  if (previous?.backdrop) {
    const closing = lifted ? 1 : 1 - smooth(hop / CLOSING);
    const reach = lifted ? pastTheEdges(geometry) : 1;
    if (closing > 0.01) lights.push(room(geometry, previous.side, closing, reach));
  }
  if (current?.backdrop) {
    const opening = smooth(arrive);
    const reach = lerp(1, pastTheEdges(geometry), lifting);
    if (opening > 0.01) lights.push(room(geometry, current.side, opening, reach));
  }
  const carried = lantern(geometry, motion);
  if (carried) lights.push(carried);
  return {
    level,
    lights,
    through: lifted ? 1 : lerp(THROUGH, 1, lifting),
    floor: lifted ? 0 : 1 - lifting,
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
