import { ORANGE, PEACH, type Rgb } from './palette';
import { type Roads, roadY, SPAN } from './road';
import { clamp, type FrameStage, type GridPoint, type StageGeometry, smooth, stageCentreX } from './stage';
import { SETTLED, stagePhases } from './timeline';

export const LEAD_SIZE = 1.2;

export const RING_SIZE = LEAD_SIZE * 1.7;

export interface LeadState extends GridPoint {
  colour: Rgb;
  core?: Rgb;
  ring: number;
  ringColour?: Rgb;
  alpha: number;
  size: number;
  pulse?: { size: number; alpha: number };
}

export interface Walk {
  roads: Roads;
  camera: number;
  walker: number;
  alpha: number;
}

export interface StageMotion {
  phases: ReturnType<typeof stagePhases>;
  x: number;
  walk?: Walk;
  lead: LeadState | undefined;
}

const STRIDE = 1.5;
const BOB = 0.22;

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

const leadOf = (walk: Walk, moving: boolean, hop: number): LeadState => {
  const bob = moving ? BOB * Math.abs(Math.sin((walk.walker / STRIDE) * Math.PI)) : 0;
  const land = clamp((hop - 0.86) / 0.14);
  return {
    x: walk.walker - walk.camera,
    y: roadY(walk.roads, walk.walker) - bob,
    colour: ORANGE,
    core: PEACH,
    ring: 0.9,
    ringColour: ORANGE,
    alpha: walk.alpha,
    size: LEAD_SIZE,
    pulse:
      moving && land > 0 && land < 1 ? { size: LEAD_SIZE * (1.7 + 2.4 * land), alpha: (1 - land) * 0.6 } : undefined,
  };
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
  const walk = walkOf(stages, frame, phases.hop, glide);
  const moving = !still && phases.hop > 0 && phases.hop < 1;
  return { phases, x, walk, lead: walk && walk.alpha > 0 ? leadOf(walk, moving, phases.hop) : undefined };
};
