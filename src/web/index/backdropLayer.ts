import { BACKDROP_INKS, type Backdrop, backdropOf, TUFT_INKS, TUFT_SHAPES } from './backdrop';
import { drawRows, imageOf, type RowSlice, rowsOnScreen } from './canvasPixels';
import { css } from './palette';
import type { FrameStage, StageGeometry } from './stage';
import type { StageMotion } from './stageTween';
import type { CanvasOf, Painted, StoryScene } from './storyPainter';

const SETTLE = 0.25;

interface Built {
  stages: StoryScene['stages'];
  key: string;
  land: Backdrop;
  image: HTMLCanvasElement;
}

const pixelsOf = (land: Backdrop): Uint8ClampedArray => {
  const pixels = new Uint8ClampedArray(land.columns * land.rows * 4);
  land.cells.forEach((ink, at) => {
    const colour = BACKDROP_INKS[ink];
    if (colour) pixels.set([colour[0], colour[1], colour[2], 255], at * 4);
  });
  return pixels;
};

const TUFT_ROWS = 4;

const drawTufts = (context: CanvasRenderingContext2D, land: Backdrop, { from, rows, y }: RowSlice) => {
  TUFT_INKS.forEach((ink, index) => {
    context.fillStyle = css(ink);
    for (const tuft of land.tufts) {
      if (tuft.ink !== index || tuft.y < from - TUFT_ROWS || tuft.y > from + rows) continue;
      const [left, top] = [tuft.x * land.cell, y + (tuft.y - from) * land.cell];
      for (const [dx, dy, width, height] of TUFT_SHAPES[tuft.shape] ?? []) {
        context.fillRect(left + dx, top + dy, width, height);
      }
    }
  });
};

export const backdropLayers = (canvasOf: CanvasOf) => {
  let built: Built | undefined;
  let waiting: { key: string; since: number } | undefined;

  const build = (stages: readonly (FrameStage | undefined)[], width: number, key: string) => {
    waiting = undefined;
    const land = backdropOf(stages, width);
    const image = land && imageOf(canvasOf, { columns: land.columns, rows: land.rows, pixels: pixelsOf(land) });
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

  return (scene: StoryScene, geometry: StageGeometry, { walk }: StageMotion): Painted => {
    if (!walk || !geometry.width || !geometry.height) return { layers: [], animating: false };
    settle(scene, geometry.width, `${walk.world.cell}:${walk.world.columns}`);
    const animating = waiting !== undefined;
    if (!built || walk.alpha <= 0.01) return { layers: [], animating };
    const { land, image } = built;
    const slice = rowsOnScreen(land.rows, walk.camera, land.cell, geometry);
    if (slice.rows <= 0) return { layers: [], animating };
    return {
      animating,
      layers: [
        {
          alpha: walk.alpha,
          draw: (context) => {
            drawRows(context, image, land.columns, land.cell, slice);
            drawTufts(context, land, slice);
          },
        },
      ],
    };
  };
};
