import { css, type Rgb } from './palette';
import { SKY_GROUND, SKY_TOP, type Sky, skyOf } from './sky';
import type { StageGeometry } from './stage';
import { hash2 } from './stageLayouts';
import { type StageMotion, type Walk, worldOnScreen } from './stageTween';
import type { CanvasOf, Layer, StoryScene } from './storyPainter';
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

const imageOf = (canvasOf: CanvasOf, sky: Sky): HTMLCanvasElement | undefined => {
  const image = canvasOf(sky.columns, sky.rows);
  const context = image.getContext('2d');
  if (!context) return undefined;
  const pixels = context.createImageData(sky.columns, sky.rows);
  pixels.data.set(sky.pixels);
  context.putImageData(pixels, 0, 0);
  return image;
};

const spark = (context: CanvasRenderingContext2D, x: number, y: number, size: number, arms: number, alpha: number) => {
  context.globalAlpha = alpha;
  context.fillRect(x, y, size, size);
  for (let arm = 1; arm <= arms; arm++) {
    context.globalAlpha = alpha * (1 - (arm - 1) / (arms + 1));
    context.fillRect(x - arm * size, y, size, size);
    context.fillRect(x + arm * size, y, size, size);
    context.fillRect(x, y - arm * size, size, size);
    context.fillRect(x, y + arm * size, size, size);
  }
};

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

  return (
    { time, still }: StoryScene,
    geometry: StageGeometry,
    { walk }: StageMotion,
  ): { layers: Layer[]; animating: boolean } => {
    if (!walk || !geometry.width || !geometry.height) return { layers: [], animating: false };
    const { world } = walk;
    const alpha = world.road ? walk.alpha : 1;
    if (alpha <= 0.01) return { layers: [], animating: false };
    const top = walk.camera - geometry.middle / world.cell;
    const key = `${world.cell}:${world.columns}`;
    if (built?.key !== key) {
      const sky = skyOf(world);
      const image = imageOf(canvasOf, sky);
      built = image ? { key, sky, image } : undefined;
    }
    if (!built || top >= built.sky.rows) return { layers: [], animating: false };
    const { sky, image } = built;
    const { width, height } = geometry;
    const from = Math.max(0, Math.floor(top));
    const rows = Math.min(sky.rows - from, Math.ceil(height / world.cell) + 2);
    const y = Math.round((from - top) * world.cell);
    const bottom = y + rows * world.cell;
    const backdrop: Layer = {
      alpha,
      draw: (context) => {
        if (y > 0) {
          context.fillStyle = css(SKY_TOP);
          context.fillRect(0, 0, width, y);
        }
        if (rows > 0) {
          context.imageSmoothingEnabled = false;
          context.drawImage(image, 0, from, sky.columns, rows, 0, y, sky.columns * world.cell, rows * world.cell);
        }
        if (!world.road && bottom < height) {
          context.fillStyle = css(SKY_GROUND);
          context.fillRect(0, bottom, width, height - bottom);
        }
      },
    };
    return { layers: [backdrop, lightsLayer(sky, walk, geometry, time, still, alpha)], animating: !still };
  };
};
