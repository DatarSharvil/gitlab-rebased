import {
  createGlow,
  decayGlow,
  ditherField,
  followPointer,
  type Glow,
  groundLevel,
  groundTile,
  hairlines,
  litColour,
  type PointerGlow,
  paintMesh,
  stampGlow,
  stampWake,
  threshold,
  type WakeTrack,
  wakeColour,
} from './ground';
import { css, GRID_INK, HAIRLINE_INK, type Rgb } from './palette';
import { clamp, type GridPoint, type StageGeometry } from './stage';
import { hash2 } from './stageLayouts';
import type { StageMotion } from './stageTween';
import type { CanvasOf, Layer, StoryScene } from './storyPainter';

const MESH_EVERY = 0.125;
const MESH_SHRINK = 4;
const TILE_CELL = 8;
const WAKE_PIXEL = 3;
const HAIRLINE = 0.09;

interface Field {
  pixel: number;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  small: HTMLCanvasElement;
  smallContext: CanvasRenderingContext2D;
  smallImage: ImageData;
  pixels?: Uint8ClampedArray;
  painted: number;
  key: string;
  light: Glow;
  lightFrom?: GridPoint;
}

const fieldOf = (
  canvasOf: CanvasOf,
  field: Field | undefined,
  { width, height, mobile }: StageGeometry,
): Field | undefined => {
  const pixel = mobile ? 4 : 5;
  const w = Math.ceil(width / pixel);
  const h = Math.ceil(height / pixel);
  if (field?.width === w && field.height === h && field.pixel === pixel) return field;
  const canvas = canvasOf(w, h);
  const small = canvasOf(Math.ceil(w / MESH_SHRINK), Math.ceil(h / MESH_SHRINK));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const smallContext = small.getContext('2d');
  if (!context || !smallContext) return undefined;
  return {
    pixel,
    width: w,
    height: h,
    canvas,
    context,
    small,
    smallContext,
    smallImage: smallContext.createImageData(small.width, small.height),
    painted: -Infinity,
    key: '',
    light: createGlow(w, h),
  };
};

const paintField = (field: Field, portrait: boolean, mobile: boolean, time: number) => {
  const key = `${portrait}${mobile}`;
  if (key === field.key && Math.abs(time - field.painted) <= MESH_EVERY) return;
  field.key = key;
  field.painted = time;
  const { small, smallImage, smallContext, context, width, height } = field;
  paintMesh(smallImage.data, small.width, small.height, time, { portrait });
  smallContext.putImageData(smallImage, 0, 0);
  context.imageSmoothingEnabled = true;
  context.drawImage(small, 0, 0, width, height);
  const image = context.getImageData(0, 0, width, height);
  ditherField(image.data, width, height, mobile);
  context.putImageData(image, 0, 0);
  field.pixels = image.data;
};

export interface PixelLayer {
  width: number;
  height: number;
  pixel: number;
  image: ImageData;
  small: HTMLCanvasElement;
  smallContext: CanvasRenderingContext2D;
  big: HTMLCanvasElement;
  bigContext: CanvasRenderingContext2D;
  gutter: CanvasPattern;
  box: { left: number; top: number; right: number; bottom: number };
}

export const pixelLayerOf = (
  canvasOf: CanvasOf,
  layer: PixelLayer | undefined,
  width: number,
  height: number,
  pixel: number,
): PixelLayer | undefined => {
  if (layer?.width === width && layer.height === height && layer.pixel === pixel) return layer;
  const small = canvasOf(width, height);
  const big = canvasOf(width * pixel, height * pixel);
  const square = canvasOf(pixel, pixel);
  const smallContext = small.getContext('2d');
  const bigContext = big.getContext('2d');
  const squareContext = square.getContext('2d');
  if (!smallContext || !bigContext || !squareContext) return undefined;
  squareContext.fillRect(0, 0, pixel - 1, pixel - 1);
  const gutter = bigContext.createPattern(square, 'repeat');
  if (!gutter) return undefined;
  const image = smallContext.createImageData(width, height);
  const box = { left: 0, top: 0, right: -1, bottom: -1 };
  return { width, height, pixel, image, small, smallContext, big, bigContext, gutter, box };
};

const ditherGlow = (
  { image: { data }, box }: PixelLayer,
  { width, values }: Glow,
  gain: number,
  colourAt: (at: number, x: number, y: number, level: number) => Rgb | undefined,
) => {
  data.fill(0);
  box.left = box.top = Infinity;
  box.right = box.bottom = -1;
  for (let at = 0; at < values.length; at++) {
    const level = values[at] ?? 0;
    if (level <= 0) continue;
    const x = at % width;
    const y = (at / width) | 0;
    if (level * gain <= threshold(x, y) * 0.9) continue;
    const colour = colourAt(at, x, y, level);
    if (!colour) continue;
    data[at * 4] = colour[0];
    data[at * 4 + 1] = colour[1];
    data[at * 4 + 2] = colour[2];
    data[at * 4 + 3] = 255;
    if (x < box.left) box.left = x;
    if (x > box.right) box.right = x;
    if (y < box.top) box.top = y;
    if (y > box.bottom) box.bottom = y;
  }
};

export const flushPixels = (layer: PixelLayer, alpha: number, blend: GlobalCompositeOperation): Layer | undefined => {
  const { small, smallContext, image, big, bigContext, gutter, pixel, box } = layer;
  if (box.right < box.left) return undefined;
  const width = box.right - box.left + 1;
  const height = box.bottom - box.top + 1;
  const [x, y, w, h] = [box.left * pixel, box.top * pixel, width * pixel, height * pixel];
  smallContext.putImageData(image, 0, 0, box.left, box.top, width, height);
  bigContext.globalCompositeOperation = 'copy';
  bigContext.imageSmoothingEnabled = false;
  bigContext.drawImage(small, box.left, box.top, width, height, x, y, w, h);
  bigContext.globalCompositeOperation = 'destination-in';
  bigContext.fillStyle = gutter;
  bigContext.fillRect(x, y, w, h);
  return { alpha, blend, draw: (context) => context.drawImage(big, x, y, w, h, x, y, w, h) };
};

interface Tile {
  pattern: CanvasPattern;
  size: number;
}

const tileOf = (canvasOf: CanvasOf, context: CanvasRenderingContext2D): Tile | undefined => {
  const { cells, dots, crosses } = groundTile();
  const size = cells * TILE_CELL;
  const element = canvasOf(size, size);
  const tileContext = element.getContext('2d');
  if (!tileContext) return undefined;
  for (const { x, y, alpha } of dots) {
    tileContext.fillStyle = css(GRID_INK, Number(alpha.toFixed(3)));
    tileContext.fillRect(x * TILE_CELL + 3, y * TILE_CELL + 3, 2, 2);
  }
  tileContext.fillStyle = css(GRID_INK, 0.1);
  for (const { x, y } of crosses) {
    tileContext.fillRect(x * TILE_CELL + TILE_CELL / 2 - 1, y * TILE_CELL + 1, 1, TILE_CELL - 2);
    tileContext.fillRect(x * TILE_CELL + 1, y * TILE_CELL + TILE_CELL / 2 - 1, TILE_CELL - 2, 1);
  }
  const pattern = context.createPattern(element, 'repeat');
  return pattern ? { pattern, size } : undefined;
};

const hairlineLayer = (width: number, height: number, alpha: number, glow: PointerGlow | undefined): Layer => ({
  alpha,
  draw: (context) => {
    const middle = clamp((glow?.y ?? 0) / height);
    const base = css(HAIRLINE_INK, HAIRLINE);
    for (const line of hairlines(width, glow)) {
      if (line.glow < 0.01) {
        context.fillStyle = base;
      } else {
        const gradient = context.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, base);
        gradient.addColorStop(Math.max(0, middle - 0.28), base);
        gradient.addColorStop(middle, css(HAIRLINE_INK, Number((HAIRLINE + 0.16 * line.glow).toFixed(3))));
        gradient.addColorStop(Math.min(1, middle + 0.28), base);
        gradient.addColorStop(1, base);
        context.fillStyle = gradient;
      }
      context.fillRect(line.x - 0.5, 0, 1, height);
    }
  },
});

export const groundLayers = (canvasOf: CanvasOf) => {
  let field: Field | undefined;
  let light: PixelLayer | undefined;
  let wakePixels: PixelLayer | undefined;
  let wake: WakeTrack | undefined;
  let wakeLit = false;
  let tile: Tile | undefined;
  let glow: PointerGlow = { x: 0, y: 0, intensity: 0 };
  let lastTime = 0;

  const lightLayer = (current: Field, level: number, alpha: number, time: number, frames: number) => {
    const { light: lit, width, height, pixels, pixel } = current;
    if (!pixels) return undefined;
    if (glow.intensity > 0.02 && level > 0) {
      const at = { x: glow.x / pixel, y: glow.y / pixel };
      const from = current.lightFrom ?? at;
      const radius = Math.ceil(width * 0.07 * (width < height ? 1.8 : 1));
      const reach = radius * (1 + Math.min(0.5, Math.hypot(at.x - from.x, at.y - from.y) / (radius * 1.5)));
      stampGlow(lit, from, at, reach, glow.intensity * level);
      current.lightFrom = at;
    } else current.lightFrom = undefined;
    if (!decayGlow(lit, 0.972 ** frames, 0.02)) return undefined;
    light = pixelLayerOf(canvasOf, light, width, height, pixel);
    if (!light) return undefined;
    const tick = (time * 14) | 0;
    ditherGlow(light, lit, 1.2, (at, _x, _y, level) => {
      const r = pixels[at * 4] ?? 0;
      const g = pixels[at * 4 + 1] ?? 0;
      const b = pixels[at * 4 + 2] ?? 0;
      return r + g + b < 30 ? undefined : litColour(r, g, b, level, level > 0.5 && hash2(at, tick) > 0.92);
    });
    return flushPixels(light, alpha, 'source-over');
  };

  const wakeLayer = (
    { width, height, unit, middle }: StageGeometry,
    { x, head }: StageMotion,
    { wake: strength, rest }: ReturnType<typeof groundLevel>,
    time: number,
    frames: number,
  ) => {
    const columns = Math.ceil(width / WAKE_PIXEL);
    const rows = Math.ceil(height / WAKE_PIXEL);
    if (wake?.glow.width !== columns || wake.glow.height !== rows) wake = { glow: createGlow(columns, rows) };
    if (head && head.alpha > 0.1 && strength > 0) {
      const at = { x: (x + head.x * unit) / WAKE_PIXEL, y: (middle + head.y * unit) / WAKE_PIXEL };
      stampWake(wake, at, strength * head.alpha, time, rest);
      wakeLit = true;
    } else wake.last = undefined;
    if (!wakeLit) return undefined;
    const { glow: track } = wake;
    wakeLit = decayGlow(track, (level) => (level > 1 ? 0.952 : 0.935) ** frames, 0.03);
    if (!wakeLit) return undefined;
    wakePixels = pixelLayerOf(canvasOf, wakePixels, track.width, track.height, WAKE_PIXEL);
    if (!wakePixels) return undefined;
    const tick = (time * 12) | 0;
    ditherGlow(wakePixels, track, 1.25, (at, x, y, level) =>
      wakeColour(x, y, level, time, level > 0.4 && hash2(at, tick) > 0.95),
    );
    return flushPixels(wakePixels, 1, 'lighter');
  };

  return (
    { stages, frame, progress, time, still, pointer }: StoryScene,
    geometry: StageGeometry,
    motion: StageMotion,
  ): Layer[] => {
    const { width, height, mobile } = geometry;
    if (!width || !height) return [];
    const clock = still ? 0 : time;
    const frames = Math.min(Math.max((time - lastTime) * 60, 0), 6);
    lastTime = time;
    glow = followPointer(glow, still ? undefined : pointer, frames);
    const ground = groundLevel(stages, frame, progress);
    const alpha = Math.min(1, ground.level * 1.25);
    const layers: (Layer | undefined)[] = [];

    if (alpha > 0.01) {
      field = fieldOf(canvasOf, field, geometry);
      const current = field;
      if (current) {
        paintField(current, width < height, mobile, clock);
        layers.push({
          alpha,
          draw: (context) => {
            context.imageSmoothingEnabled = false;
            context.drawImage(current.canvas, 0, 0, current.width * current.pixel, current.height * current.pixel);
          },
        });
        if (!still) layers.push(lightLayer(current, ground.light, alpha, clock, frames));
      }
      const ox = Math.round(clock * 2.6);
      const oy = Math.round(clock * 1.2);
      layers.push({
        alpha: alpha * 0.3,
        draw: (context) => {
          tile ??= tileOf(canvasOf, context);
          if (!tile) return;
          const [dx, dy] = [ox % tile.size, oy % tile.size];
          context.save();
          context.translate(dx, dy);
          context.fillStyle = tile.pattern;
          context.fillRect(-dx, -dy, width, height);
          context.restore();
        },
      });
      layers.push(
        hairlineLayer(width, height, alpha, still ? undefined : { ...glow, intensity: glow.intensity * ground.light }),
      );
    }
    if (!still) layers.push(wakeLayer(geometry, motion, ground, time, frames));
    return layers.filter((layer) => layer !== undefined);
  };
};
