import { coverOf } from './sky';
import {
  besideRoad,
  type FrameStage,
  type GridPoint,
  lerp,
  type StageGeometry,
  smooth,
  stageCentreX,
  stageGrounded,
} from './stage';
import type { StoryScene } from './storyPainter';
import { SETTLED, stagePhases } from './timeline';
import { type World, worldOf } from './world';

const SWOOP_OUT = 14;

const SWOOP_WOBBLE = 3;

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

export const roomOnScreen = (
  { walk }: StageMotion,
  index: number,
  stage: FrameStage | undefined,
  geometry: StageGeometry,
): GridPoint | undefined => {
  const room = walk?.world.rooms[index];
  if (!walk || !room) return undefined;
  const at = worldOnScreen(walk, geometry, { x: room.column, y: room.row });
  const roadX = ((walk.world.roadX(room.row) - room.column) * walk.world.cell) / geometry.unit;
  const away = stage?.reach === undefined || geometry.mobile ? 0 : besideRoad(roadX, stage.reach);
  return { x: at.x + away * geometry.unit, y: at.y - (stage?.road ?? 0) * geometry.unit };
};

export const roadXInRoom = (
  motion: StageMotion,
  index: number,
  stage: FrameStage | undefined,
  geometry: StageGeometry,
): number | undefined => {
  const room = motion.walk?.world.rooms[index];
  const at = roomOnScreen(motion, index, stage, geometry);
  if (!motion.walk || !room || !at) return undefined;
  return (motion.walk.world.roadX(room.row) * motion.walk.world.cell - at.x) / geometry.unit;
};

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

const walkOf = (
  stages: readonly (FrameStage | undefined)[],
  world: World,
  frame: number,
  hop: number,
  glide: number,
  still: boolean,
): Walk | undefined => {
  const from = world.rooms[frame - 1]?.row;
  const to = world.rooms[frame];
  const onRoad = (row: number, alpha: number, camera = row): Walk => ({
    world,
    camera,
    headRow: row,
    headColumn: world.roadX(row),
    alpha,
  });
  if (stageGrounded(stages[frame])) {
    const { camera, lead } = coverOf(world);
    return { world, camera, headRow: lead.y, headColumn: lead.x, alpha: world.road ? 1 : 0 };
  }
  if (to && from === undefined && stageGrounded(stages[frame - 1])) {
    const { camera, lead } = coverOf(world);
    const down = swoop(world, lead, { x: world.roadX(to.row), y: to.row }, smooth(hop), still);
    return { world, camera: lerp(camera, to.row, glide), headRow: down.y, headColumn: down.x, alpha: 1 };
  }
  if (from === undefined && to === undefined) return undefined;
  if (from === undefined) return onRoad(to?.row ?? 0, smooth(hop));
  if (to === undefined) return onRoad(from, 1 - smooth(hop));
  return onRoad(lerp(from, to.row, smooth(hop)), 1, lerp(from, to.row, glide));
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
  const fromSide = stages[frame - 1]?.side ?? stages[frame]?.side ?? 'right';
  const x = stageCentreX(geometry, fromSide, stages[frame]?.side ?? fromSide, still ? 1 : progress);
  return motionOf(phases, x, walkOf(stages, worldOf(stages, geometry.width), frame, phases.hop, glide, still));
};
