import { BACKDROP_INKS, type Backdrop, backdropOf } from './backdrop';
import type { FrameStage, StageGeometry } from './stage';
import type { StageMotion } from './stageTween';
import type { CanvasOf, Layer, StoryScene } from './storyPainter';

const SETTLE = 0.25;

interface Built {
  stages: StoryScene['stages'];
  key: string;
  land: Backdrop;
  image: HTMLCanvasElement;
}

const imageOf = (canvasOf: CanvasOf, land: Backdrop): HTMLCanvasElement | undefined => {
  const image = canvasOf(land.columns, land.rows);
  const context = image.getContext('2d');
  if (!context) return undefined;
  const pixels = context.createImageData(land.columns, land.rows);
  land.cells.forEach((ink, at) => {
    const colour = BACKDROP_INKS[ink];
    if (colour) pixels.data.set([colour[0], colour[1], colour[2], 255], at * 4);
  });
  context.putImageData(pixels, 0, 0);
  return image;
};

export const backdropLayers = (canvasOf: CanvasOf) => {
  let built: Built | undefined;
  let waiting: { key: string; since: number } | undefined;

  const build = (stages: readonly (FrameStage | undefined)[], width: number, key: string) => {
    waiting = undefined;
    const land = backdropOf(stages, width);
    const image = land && imageOf(canvasOf, land);
    built = land && image ? { stages, key, land, image } : undefined;
  };

  const settle = ({ stages, time, still }: StoryScene, width: number, key: string) => {
    if (built?.stages === stages && built.key === key) waiting = undefined;
    else if (!built || built.stages !== stages || still) build(stages, width, key);
    else {
      if (waiting?.key !== key) waiting = { key, since: time };
      if (time - waiting.since >= SETTLE) build(stages, width, key);
    }
  };

  return (
    scene: StoryScene,
    geometry: StageGeometry,
    { walk }: StageMotion,
  ): { layers: Layer[]; settling: boolean } => {
    if (!walk || !geometry.width || !geometry.height) return { layers: [], settling: false };
    settle(scene, geometry.width, `${walk.world.cell}:${walk.world.columns}`);
    const settling = waiting !== undefined;
    if (!built || walk.alpha <= 0.01) return { layers: [], settling };
    const { land, image } = built;
    const top = walk.camera - geometry.middle / land.cell;
    const from = Math.max(0, Math.floor(top));
    const rows = Math.min(land.rows - from, Math.ceil(geometry.height / land.cell) + 2);
    if (rows <= 0) return { layers: [], settling };
    const y = Math.round((from - top) * land.cell);
    const draw: Layer['draw'] = (context) => {
      context.imageSmoothingEnabled = false;
      context.drawImage(image, 0, from, land.columns, rows, 0, y, land.columns * land.cell, rows * land.cell);
    };
    return { settling, layers: [{ alpha: walk.alpha, draw }] };
  };
};
