import { backdropLayers } from './backdropLayer';
import { cometTail } from './cometTail';
import { leadLayer } from './leadLayer';
import { skyLayers } from './skyLayer';
import { type FrameStage, stageGeometry } from './stage';
import { stageLayers } from './stageLayers';
import { headOnScreen, stageMotion } from './stageTween';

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
}

export type CanvasOf = (width: number, height: number) => HTMLCanvasElement;

export interface Layer {
  alpha?: number;
  blend?: GlobalCompositeOperation;
  draw: (context: CanvasRenderingContext2D) => void;
}

export interface Painted {
  layers: Layer[];
  animating: boolean;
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

export const storyPainter = (canvases: { ground: HTMLCanvasElement; stage: HTMLCanvasElement }, canvasOf: CanvasOf) => {
  const ground = canvasSurface(canvases.ground);
  const sky = skyLayers(canvasOf);
  const backdrop = backdropLayers(canvasOf);
  const stage = canvasSurface(canvases.stage);
  const tail = cometTail();
  const none: Painted = { layers: [], animating: false };

  return (scene: StoryScene): boolean => {
    const { width, height, ratio, forced, still, time } = scene;
    const geometry = stageGeometry(width, height);
    const motion = stageMotion(scene.stages, scene.frame, scene.progress, geometry, still);
    const heavens = forced ? none : sky(scene, geometry, motion);
    const land = forced ? none : backdrop(scene, geometry, motion);
    const head = headOnScreen(motion, geometry);
    const shown = head && motion.walk && motion.head && width && height ? motion.head : undefined;
    const trail = tail(motion.walk, shown, geometry, time, still || forced);
    const lead =
      head && motion.walk && shown
        ? [...(trail ? [trail] : []), leadLayer(motion.walk.world.cell, head, shown.alpha, time, still)]
        : [];
    const staged = forced ? [] : [...stageLayers(scene, geometry, motion), ...lead];
    ground(width, height, 1, [...heavens.layers, ...land.layers]);
    stage(width, height, ratio, staged);
    return !still && (heavens.animating || land.animating || staged.some(({ blend }) => blend !== 'destination-out'));
  };
};
