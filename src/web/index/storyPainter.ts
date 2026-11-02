import { fogLayers } from './fogLayers';
import { lightLayers } from './lightLayers';
import { sceneLights } from './lights';
import type { Gathering } from './meter';
import { type FrameStage, type GridPoint, stageGeometry } from './stage';
import { stageLayers } from './stageLayers';
import { openingScene, storyMotion } from './stageTween';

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

export const storyPainter = (canvases: { ground: HTMLCanvasElement; stage: HTMLCanvasElement }, canvasOf: CanvasOf) => {
  const ground = canvasSurface(canvases.ground);
  const fog = fogLayers(canvasOf);
  const stage = { layers: stageLayers(canvasOf), paint: canvasSurface(canvases.stage) };
  const lights = sceneLights();

  return (asked: StoryScene): boolean => {
    const scene = openingScene(asked);
    const { width, height, ratio, forced } = scene;
    const geometry = stageGeometry(width, height);
    const shown = lights(asked, geometry, storyMotion(asked, geometry));
    const { veils, layers } = lightLayers(scene, geometry, shown);
    const fogged = forced ? [] : fog({ ...scene, time: shown.drift }, geometry, shown.motion);
    const staged = forced ? [] : [...stage.layers(scene, geometry, shown.motion), ...layers];
    ground(width, height, 1, fogged.length ? [...fogged, ...veils] : []);
    stage.paint(width, height, ratio, staged);
    return !scene.still && (fogged.length > 0 || staged.some(({ blend }) => blend !== 'destination-out'));
  };
};
