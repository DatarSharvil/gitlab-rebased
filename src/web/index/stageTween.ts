import type { Rgb } from './palette';
import { type Roads, roadY, SPAN } from './road';
import { type FrameStage, type GridPoint, type StageGeometry, smooth, stageCentreX, stageGrounded } from './stage';
import type { StoryScene } from './storyPainter';
import { SETTLED, stagePhases } from './timeline';

export const LEAD_SIZE = 1.2;

export const RING_SIZE = LEAD_SIZE * 1.7;

export interface WalkStop {
  at: number;
  ink: Rgb;
  lit: boolean;
}

export interface Walk {
  roads: Roads;
  camera: number;
  walker: number;
  alpha: number;
  stops?: readonly WalkStop[];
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

export const roomOffset = (walk: Walk | undefined, frame: number): number => (walk ? frame * SPAN - walk.camera : 0);

const walkOf = (stages: readonly (FrameStage | undefined)[], frame: number, hop: number, glide: number) => {
  const roads = stages.map((stage) => stage?.road);
  const from = roads[frame - 1];
  const to = roads[frame];
  if (from === undefined && to === undefined) return undefined;
  if (from === undefined) return { roads, camera: frame * SPAN, walker: frame * SPAN, alpha: smooth(hop) };
  if (to === undefined)
    return { roads, camera: (frame - 1) * SPAN, walker: (frame - 1) * SPAN, alpha: 1 - smooth(hop) };
  const camera = (frame - 1 + glide) * SPAN;
  return { roads, camera, walker: (frame - 1 + smooth(hop)) * SPAN, alpha: 1 };
};

const headOf = (walk: Walk): RoadHead => ({
  x: walk.walker - walk.camera,
  y: roadY(walk.roads, walk.walker),
  alpha: walk.alpha,
});

const motionOf = (phases: StageMotion['phases'], x: number, walk: Walk | undefined): StageMotion => ({
  phases,
  x,
  walk,
  head: walk && walk.alpha > 0 ? headOf(walk) : undefined,
});

export const headOnScreen = ({ x, head }: StageMotion, { unit, middle }: StageGeometry): GridPoint | undefined =>
  head && { x: x + head.x * unit, y: middle + head.y * unit };

export const walkedTo = (motion: StageMotion, walker: number, stops: readonly WalkStop[]): StageMotion =>
  motion.walk ? motionOf(motion.phases, motion.x, { ...motion.walk, walker, stops }) : motion;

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
  return motionOf(phases, x, walkOf(stages, frame, phases.hop, glide));
};
