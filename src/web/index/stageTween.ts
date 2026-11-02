import { coverOf } from './sky';
import {
  artPixel,
  besideRoad,
  type FrameStage,
  type GridPoint,
  lerp,
  type StageGeometry,
  smooth,
  stageAt,
  stageCentreX,
  stageGrounded,
} from './stage';
import type { StoryScene } from './storyPainter';
import { SETTLED, stagePhases } from './timeline';
import { type World, worldOf } from './world';

const SWOOP_OUT = 14;

const SWOOP_WOBBLE = 3;

const LEAVE = 0.35;

const REST = { from: 0.45, over: 0.25 };

export interface Walk {
  world: World;
  camera: number;
  headRow: number;
  headColumn: number;
  alpha: number;
}

export interface RoadHead extends GridPoint {
  alpha: number;
}

export interface StageMotion {
  phases: ReturnType<typeof stagePhases>;
  x: number;
  walk?: Walk;
  head: RoadHead | undefined;
}

export const worldOnScreen = (walk: Walk, { middle }: StageGeometry, { x, y }: GridPoint): GridPoint => ({
  x: x * walk.world.cell,
  y: middle + (y - walk.camera) * walk.world.cell,
});

const originOf = (
  world: World,
  index: number,
  stage: FrameStage | undefined,
  { unit, mobile }: StageGeometry,
): GridPoint | undefined => {
  const room = world.rooms[index];
  if (!room) return undefined;
  const scale = unit / world.cell;
  const roadX = (world.roadX(room.row) - room.column) / scale;
  const away = stage?.reach === undefined || mobile ? 0 : besideRoad(roadX, stage.reach);
  return { x: room.column + away * scale, y: room.row - (stage?.road ?? 0) * scale };
};

const roadXOf = (world: World, index: number, origin: GridPoint, { unit }: StageGeometry): number =>
  ((world.roadX(world.rooms[index]?.row ?? 0) - origin.x) * world.cell) / unit;

export const roomOnScreen = (
  { walk }: StageMotion,
  index: number,
  stage: FrameStage | undefined,
  geometry: StageGeometry,
): GridPoint | undefined => {
  const origin = walk && originOf(walk.world, index, stage, geometry);
  return walk && origin && worldOnScreen(walk, geometry, origin);
};

export const roadXInRoom = (
  { walk }: StageMotion,
  index: number,
  stage: FrameStage | undefined,
  geometry: StageGeometry,
): number | undefined => {
  const origin = walk && originOf(walk.world, index, stage, geometry);
  return walk && origin && roadXOf(walk.world, index, origin, geometry);
};

const focusOf = (
  world: World,
  index: number,
  stage: FrameStage | undefined,
  geometry: StageGeometry,
): GridPoint | undefined => {
  const room = world.rooms[index];
  const origin = originOf(world, index, stage, geometry);
  const focus = stageAt(stage, geometry.mobile)?.focus;
  if (!room || !origin) return undefined;
  if (!focus) return { x: world.roadX(room.row), y: room.row };
  const { x, y, art, road } = focus({ roadX: roadXOf(world, index, origin, geometry) });
  if (road) return { x: world.roadX(room.row + y) + (room.side === 'left' ? -x : x), y: room.row + y };
  const [scale, pixel] = [geometry.unit / world.cell, artPixel(geometry) / world.cell];
  return { x: origin.x + x * scale + (art?.x ?? 0) * pixel, y: origin.y + y * scale + (art?.y ?? 0) * pixel };
};

const between = (from: GridPoint, to: GridPoint, t: number): GridPoint => ({
  x: lerp(from.x, to.x, t),
  y: lerp(from.y, to.y, t),
});

const swoop = (world: World, from: GridPoint, to: GridPoint, along: number, still: boolean): GridPoint => {
  const bend = { x: from.x + (to.x - from.x) * 0.15 + SWOOP_OUT, y: lerp(from.y, to.y, 0.55) };
  const wobble = still ? 0 : Math.sin(along * Math.PI * 2) * SWOOP_WOBBLE * (1 - along);
  const quadratic = (a: number, b: number, c: number) =>
    (1 - along) * (1 - along) * a + 2 * (1 - along) * along * b + along * along * c;
  return {
    x: Math.min(world.columns - 1, quadratic(from.x, bend.x, to.x) + wobble),
    y: quadratic(from.y, bend.y, to.y),
  };
};

interface Steps {
  hop: number;
  glide: number;
  rest: number;
  still: boolean;
}

const walkOf = (
  stages: readonly (FrameStage | undefined)[],
  world: World,
  frame: number,
  geometry: StageGeometry,
  { hop, glide, rest, still }: Steps,
): Walk | undefined => {
  const from = world.rooms[frame - 1]?.row;
  const to = world.rooms[frame]?.row;
  const walk = (camera: number, alpha: number, { x, y }: GridPoint): Walk => ({
    world,
    camera,
    headRow: y,
    headColumn: x,
    alpha,
  });
  const onRoad = (row: number): GridPoint => ({ x: world.roadX(row), y: row });
  const here = focusOf(world, frame, stages[frame], geometry);
  const there = focusOf(world, frame - 1, stages[frame - 1], geometry);
  const settled = (on: GridPoint) => (here ? between(on, here, smooth(rest)) : on);
  if (stageGrounded(stages[frame])) {
    const { camera, lead } = coverOf(world);
    return walk(camera, world.road ? 1 : 0, lead);
  }
  if (to !== undefined && from === undefined && stageGrounded(stages[frame - 1])) {
    const { camera, lead } = coverOf(world);
    const down = swoop(world, lead, onRoad(to), smooth(hop), still);
    return walk(lerp(camera, to, glide), 1, settled(down));
  }
  if (to !== undefined && from === undefined) return walk(to, smooth(hop), settled(onRoad(to)));
  if (from === undefined || !there) return undefined;
  if (to === undefined) return walk(from, 1 - smooth(hop), there);
  const back = between(there, onRoad(lerp(from, to, smooth(hop))), smooth(hop / LEAVE));
  return walk(lerp(from, to, glide), 1, settled(back));
};

const headOf = (walk: Walk): RoadHead => ({ x: walk.headColumn, y: walk.headRow, alpha: walk.alpha });

const motionOf = (phases: StageMotion['phases'], x: number, walk: Walk | undefined): StageMotion => ({
  phases,
  x,
  walk,
  head: walk && walk.alpha > 0 ? headOf(walk) : undefined,
});

export const headOnScreen = ({ walk, head }: StageMotion, geometry: StageGeometry): GridPoint | undefined =>
  walk && head && worldOnScreen(walk, geometry, head);

export const storyMotion = ({ stages, frame, progress, still }: StoryScene, geometry: StageGeometry): StageMotion =>
  stageMotion(stages, frame, progress, geometry, still);

export const stageMotion = (
  stages: readonly (FrameStage | undefined)[],
  frame: number,
  progress: number,
  geometry: StageGeometry,
  still: boolean,
): StageMotion => {
  const phases = still || frame === 0 ? SETTLED : stagePhases(progress);
  const glide = still ? 1 : smooth(progress / 0.5);
  const rest = still ? 1 : (progress - REST.from) / REST.over;
  const fromSide = stages[frame - 1]?.side ?? stages[frame]?.side ?? 'right';
  const x = stageCentreX(geometry, fromSide, stages[frame]?.side ?? fromSide, still ? 1 : progress);
  const world = worldOf(stages, geometry.width);
  return motionOf(phases, x, walkOf(stages, world, frame, geometry, { hop: phases.hop, glide, rest, still }));
};
