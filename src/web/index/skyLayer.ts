import { drawRows, imageOf, rowsOnScreen, spark } from './canvasPixels';
import { css, type Rgb } from './palette';
import { SKY_TOP, type Sky, skyOf, TREELINE } from './sky';
import type { StageGeometry } from './stage';
import { hash2 } from './stageLayouts';
import { type StageMotion, type Walk, worldOnScreen } from './stageTween';
import type { CanvasOf, Layer, Painted, StoryScene } from './storyPainter';
import { HORIZON } from './world';

const HALO_INK: Rgb = [255, 226, 194];
const COMET = { every: 6.5, wait: 1.5, scatter: 2.5, across: 50, down: 22, tail: 12 };
const COMET_INKS: readonly Rgb[] = [
  [255, 244, 236],
  [255, 201, 166],
  [255, 127, 193],
  [155, 125, 224],
];

interface Built {
  key: string;
  sky: Sky;
  image: HTMLCanvasElement;
}

const twinkle = (time: number, phase: number, pace: number) => Math.sin(time / pace + phase);

const cometAt = (sky: Sky, time: number) => {
  const round = Math.floor(time / COMET.every);
  const since = time - round * COMET.every - COMET.wait - hash2(round, 3) * COMET.scatter;
  if (since <= 0 || since >= 1) return undefined;
  return {
    x: sky.columns * (0.5 + 0.45 * hash2(round, 5)) - since * COMET.across,
    y: HORIZON - sky.span + 3 + hash2(round, 7) * sky.span * 0.3 + since * COMET.down,
    since,
  };
};

const lightsLayer = (
  sky: Sky,
  walk: Walk,
  geometry: StageGeometry,
  time: number,
  still: boolean,
  alpha: number,
): Layer => ({
  alpha,
  draw: (context) => {
    const size = Math.max(2, Math.round(walk.world.cell / 2));
    const base = context.globalAlpha;
    const screen = (x: number, y: number) => {
      const point = worldOnScreen(walk, geometry, { x, y });
      return { x: Math.round(point.x), y: Math.round(point.y) };
    };
    const shown = ({ y }: { y: number }) => y > -size * 5 && y < geometry.height + size * 5;
    context.fillStyle = css(HALO_INK);
    for (const { x, y, phase, pace } of sky.halo) {
      const lit = still ? 0.5 : Math.max(0, twinkle(time, phase, pace));
      const at = screen(x, y);
      if (lit < 0.05 || !shown(at)) continue;
      context.globalAlpha = base * lit * 0.8;
      context.fillRect(at.x, at.y, size, size);
    }
    for (const { x, y, kind, ink, phase, pace } of sky.stars) {
      const at = screen(x, y);
      if (!shown(at)) continue;
      const lit = still ? 0.7 : 0.5 + 0.5 * twinkle(time, phase, pace);
      context.fillStyle = css(ink);
      if (kind === 0) {
        context.globalAlpha = base * (0.35 + 0.55 * lit);
        context.fillRect(at.x, at.y, size, size);
      } else if (kind === 1) spark(context, at.x, at.y, size, 1, base * (0.4 + 0.6 * lit));
      else if (kind === 2) spark(context, at.x, at.y, size, lit > 0.75 ? 3 : 2, base * (0.6 + 0.4 * lit));
      else {
        spark(context, at.x, at.y, size, lit > 0.7 ? 4 : 3, base * (0.8 + 0.2 * lit));
        if (lit <= 0.6) continue;
        context.globalAlpha = base * 0.5 * lit;
        for (const [dx, dy] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const) {
          context.fillRect(at.x + dx * size, at.y + dy * size, size, size);
        }
      }
    }
    const comet = still ? undefined : cometAt(sky, time);
    if (!comet) return;
    for (let bit = COMET.tail - 1; bit >= 0; bit--) {
      const at = screen(comet.x + bit * 1.25, comet.y - bit * 0.55);
      const side = bit < 3 ? 2 * size : size;
      context.globalAlpha = base * Math.sin(Math.PI * comet.since) * (1 - bit / COMET.tail);
      context.fillStyle = css(COMET_INKS[bit < 1 ? 0 : bit < 4 ? 1 : bit < 8 ? 2 : 3] ?? SKY_TOP);
      context.fillRect(at.x, at.y, side, side);
    }
  },
});

export const skyLayers = (canvasOf: CanvasOf) => {
  let built: Built | undefined;

  return ({ time, still }: StoryScene, geometry: StageGeometry, { walk }: StageMotion): Painted => {
    if (!walk || !geometry.width || !geometry.height) return { layers: [], animating: false };
    const { world } = walk;
    const alpha = world.road ? walk.alpha : 1;
    if (alpha <= 0.01) return { layers: [], animating: false };
    const key = `${world.cell}:${world.columns}`;
    if (built?.key !== key) {
      const sky = skyOf(world);
      const image = imageOf(canvasOf, sky);
      built = image ? { key, sky, image } : undefined;
    }
    if (!built) return { layers: [], animating: false };
    const { sky, image } = built;
    const slice = rowsOnScreen(sky.rows, walk.camera, world.cell, geometry);
    if (slice.rows <= 0) return { layers: [], animating: false };
    const { width, height } = geometry;
    const { y } = slice;
    const bottom = y + slice.rows * world.cell;
    const sunset: Layer = {
      alpha,
      draw: (context) => {
        if (y > 0) {
          context.fillStyle = css(SKY_TOP);
          context.fillRect(0, 0, width, y);
        }
        drawRows(context, image, sky.columns, world.cell, slice);
        if (!world.road && bottom < height) {
          context.fillStyle = css(TREELINE);
          context.fillRect(0, bottom, width, height - bottom);
        }
      },
    };
    return { layers: [sunset, lightsLayer(sky, walk, geometry, time, still, alpha)], animating: !still };
  };
};
