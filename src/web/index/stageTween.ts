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

export const LEAD_SIZE = 1.2;

export const RING_SIZE = LEAD_SIZE * 1.7;

export interface Walk {
  world: World;
  camera: number;
  walker: number;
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
  const spine = ((walk.world.spineX(room.row) - room.column) * walk.world.cell) / geometry.unit;
  const away = stage?.reach === undefined ? 0 : besideRoad(spine, stage.reach);
  return { x: at.x + away * geometry.unit, y: at.y - (stage?.road ?? 0) * geometry.unit };
};

export const roadInRoom = (
  motion: StageMotion,
  index: number,
  stage: FrameStage | undefined,
  geometry: StageGeometry,
): number | undefined => {
  const room = motion.walk?.world.rooms[index];
  const at = roomOnScreen(motion, index, stage, geometry);
  if (!motion.walk || !room || !at) return undefined;
  return (motion.walk.world.spineX(room.row) * motion.walk.world.cell - at.x) / geometry.unit;
};

const walkOf = (world: World, frame: number, hop: number, glide: number): Walk | undefined => {
  const from = world.rooms[frame - 1]?.row;
  const to = world.rooms[frame]?.row;
  if (from === undefined && to === undefined) return undefined;
  if (from === undefined) return { world, camera: to ?? 0, walker: to ?? 0, alpha: smooth(hop) };
  if (to === undefined) return { world, camera: from, walker: from, alpha: 1 - smooth(hop) };
  return { world, camera: lerp(from, to, glide), walker: lerp(from, to, smooth(hop)), alpha: 1 };
};

const headOf = (walk: Walk): RoadHead => ({ x: walk.world.spineX(walk.walker), y: walk.walker, alpha: walk.alpha });

const motionOf = (phases: StageMotion['phases'], x: number, walk: Walk | undefined): StageMotion => ({
  phases,
  x,
  walk,
  head: walk && walk.alpha > 0 ? headOf(walk) : undefined,
});

export const headOnScreen = ({ walk, head }: StageMotion, geometry: StageGeometry): GridPoint | undefined =>
  walk && head && worldOnScreen(walk, geometry, head);

const opensOnFirstRoom = ({ stages, frame }: StoryScene) =>
  frame <= 1 && stageGrounded(stages[0]) && stages[1] !== undefined;

export const openingScene = (scene: StoryScene): StoryScene =>
  opensOnFirstRoom(scene) ? { ...scene, frame: 1, progress: 1 } : scene;

export const storyMotion = (asked: StoryScene, geometry: StageGeometry): StageMotion => {
  const { stages, frame, progress, still } = openingScene(asked);
  const motion = stageMotion(stages, frame, progress, geometry, still);
  if (!opensOnFirstRoom(asked)) return motion;
  const action = asked.frame === 0 ? 0 : asked.still ? 1 : stagePhases(asked.progress).action;
  return { ...motion, phases: { ...motion.phases, action } };
};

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
  return motionOf(phases, x, walkOf(worldOf(stages, geometry.width), frame, phases.hop, glide));
};
