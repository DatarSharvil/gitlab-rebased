import { fogLayers } from './fogLayers';
import type { Gathering } from './meter';
import { meterLayers } from './meterLayers';
import { type FrameStage, type GridPoint, stageGeometry, stageGrounded } from './stage';
import { stageLayers } from './stageLayers';
import { type StageMotion, stageMotion } from './stageTween';
import { stagePhases } from './timeline';

export interface StoryScene {
  stages: readonly (FrameStage | undefined)[];
  frame: number;
  progress: number;
  width: number;
  height: number;
  ratio: number;
  time: number;
  still: boolean;
  forced: boolean;
  pointer?: GridPoint;
  gathering?: Gathering;
}

export type CanvasOf = (width: number, height: number) => HTMLCanvasElement;

export interface Layer {
  alpha?: number;
  blend?: GlobalCompositeOperation;
  draw: (context: CanvasRenderingContext2D) => void;
}

export const canvasSurface = (canvas: HTMLCanvasElement) => {
  let painted = true;
  return (width: number, height: number, ratio: number, layers: readonly Layer[]) => {
    const context = canvas.getContext('2d');
    if (!context) return;
    const backing = { width: Math.round(width * ratio), height: Math.round(height * ratio) };
    if (canvas.width !== backing.width || canvas.height !== backing.height) Object.assign(canvas, backing);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (painted) context.clearRect(0, 0, width, height);
    painted = layers.length > 0;
    for (const { alpha = 1, blend = 'source-over', draw } of layers) {
      context.globalAlpha = alpha;
      context.globalCompositeOperation = blend;
      draw(context);
    }
  };
};

const opensOnFirstRoom = ({ stages, frame }: StoryScene) =>
  frame <= 1 && stageGrounded(stages[0]) && stages[1] !== undefined;

const openingScene = (scene: StoryScene): StoryScene =>
  opensOnFirstRoom(scene) ? { ...scene, frame: 1, progress: 1 } : scene;

const openingMotion = (scene: StoryScene, motion: StageMotion): StageMotion => {
  if (!opensOnFirstRoom(scene)) return motion;
  const action = scene.frame === 0 ? 0 : scene.still ? 1 : stagePhases(scene.progress).action;
  return { ...motion, phases: { ...motion.phases, action } };
};

export const storyPainter = (canvases: { ground: HTMLCanvasElement; stage: HTMLCanvasElement }, canvasOf: CanvasOf) => {
  const ground = canvasSurface(canvases.ground);
  const fog = fogLayers(canvasOf);
  const stage = { layers: stageLayers(canvasOf), paint: canvasSurface(canvases.stage) };
  const meter = meterLayers();

  return (asked: StoryScene): void => {
    const scene = openingScene(asked);
    const { stages, frame, progress, width, height, ratio, still, forced, gathering } = scene;
    const geometry = stageGeometry(width, height);
    const opened = openingMotion(asked, stageMotion(stages, frame, progress, geometry, still));
    if (!gathering) {
      ground(width, height, 1, fog(scene, geometry, opened));
      stage.paint(width, height, ratio, stage.layers(scene, geometry, opened));
      return;
    }
    const { drift, motion, veils, layers } = meter(scene, gathering, geometry, opened);
    ground(width, height, 1, forced ? [] : [...fog({ ...scene, time: drift }, geometry, motion), ...veils]);
    stage.paint(width, height, ratio, forced ? [] : [...stage.layers(scene, geometry, motion), ...layers]);
  };
};
