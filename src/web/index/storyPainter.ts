import { fogLayers } from './fogLayers';
import { groundLayers } from './groundLayers';
import { type CellTarget, type FrameStage, type GridPoint, stageGeometry } from './stage';
import { stageLayers } from './stageLayers';
import { settledCells, stageMotion } from './stageTween';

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
}

export type CanvasOf = (width: number, height: number) => HTMLCanvasElement;

export interface Layer {
  alpha?: number;
  blend?: GlobalCompositeOperation;
  draw: (context: CanvasRenderingContext2D) => void;
}

export interface Settled {
  stages: StoryScene['stages'];
  cells: (CellTarget[] | undefined)[];
  faded: (CellTarget[] | undefined)[];
}

const settledOf = (stages: StoryScene['stages']): Settled => {
  const cells = stages.map(settledCells);
  return { stages, cells, faded: cells.map((settled) => settled?.map((cell) => ({ ...cell, alpha: 0 }))) };
};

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
  const ground = { layers: groundLayers(canvasOf), paint: canvasSurface(canvases.ground) };
  const fog = fogLayers(canvasOf);
  const stage = { layers: stageLayers(canvasOf), paint: canvasSurface(canvases.stage) };
  let settled: Settled | undefined;

  return (scene: StoryScene): void => {
    const { stages, frame, progress, width, height, ratio, still } = scene;
    if (settled?.stages !== stages) settled = settledOf(stages);
    const geometry = stageGeometry(width, height);
    const motion = stageMotion(stages, settled.cells, frame, progress, geometry, still);
    ground.paint(width, height, 1, [...fog(scene, geometry, motion), ...ground.layers(scene, geometry, motion)]);
    stage.paint(width, height, ratio, stage.layers(scene, geometry, motion, settled));
  };
};
