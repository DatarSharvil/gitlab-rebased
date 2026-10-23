<script setup lang="ts">
import { computed, onMounted, onUnmounted, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import {
  createGlow,
  decayGlow,
  ditherField,
  type FieldOptions,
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
import { type FrameStage, type GridPoint, stageGeometry } from './stage';
import { hash2 } from './stageLayouts';
import { settledCells, stageMotion } from './stageTween';

const { stages, frame, progress } = defineProps<{
  stages: readonly (FrameStage | undefined)[];
  frame: number;
  progress: number;
}>();

const MESH_EVERY = 0.125;
const MESH_SHRINK = 4;
const TILE_CELL = 8;
const WAKE_PIXEL = 3;
const HAIRLINE = 0.09;

const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const reduced = useReducedMotion();
const settled = computed(() => stages.map(settledCells));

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

let field: Field | undefined;
let wake: WakeTrack | undefined;
let wakeLit = false;
let tile: { pattern: CanvasPattern; size: number } | undefined;
let target: GridPoint | undefined;
let glow: PointerGlow = { x: 0, y: 0, intensity: 0 };
let looping = 0;
let lastTime = 0;
let drawn = true;
const size = { width: 0, height: 0 };

const fieldOf = (width: number, height: number, mobile: boolean): Field | undefined => {
  const pixel = mobile ? 4 : 5;
  const w = Math.ceil(width / pixel);
  const h = Math.ceil(height / pixel);
  if (field?.width === w && field.height === h && field.pixel === pixel) return field;
  const fieldCanvas = document.createElement('canvas');
  Object.assign(fieldCanvas, { width: w, height: h });
  const small = document.createElement('canvas');
  Object.assign(small, { width: Math.ceil(w / MESH_SHRINK), height: Math.ceil(h / MESH_SHRINK) });
  const context = fieldCanvas.getContext('2d', { willReadFrequently: true });
  const smallContext = small.getContext('2d');
  if (!context || !smallContext) return undefined;
  field = {
    pixel,
    width: w,
    height: h,
    canvas: fieldCanvas,
    context,
    small,
    smallContext,
    smallImage: smallContext.createImageData(small.width, small.height),
    painted: -Infinity,
    key: '',
    light: createGlow(w, h),
  };
  return field;
};

const paintField = (current: Field, options: FieldOptions, mobile: boolean, time: number) => {
  const key = `${options.portrait}${mobile}`;
  if (key === current.key && Math.abs(time - current.painted) <= MESH_EVERY) return;
  current.key = key;
  current.painted = time;
  const { small, smallImage, smallContext, context, width, height } = current;
  paintMesh(smallImage.data, small.width, small.height, time, options);
  smallContext.putImageData(smallImage, 0, 0);
  context.imageSmoothingEnabled = true;
  context.drawImage(small, 0, 0, width, height);
  const image = context.getImageData(0, 0, width, height);
  ditherField(image.data, width, height, mobile);
  context.putImageData(image, 0, 0);
  current.pixels = image.data;
};

interface PixelLayer {
  width: number;
  height: number;
  pixel: number;
  image: ImageData;
  small: HTMLCanvasElement;
  smallContext: CanvasRenderingContext2D;
  big: HTMLCanvasElement;
  bigContext: CanvasRenderingContext2D;
  gutter: CanvasPattern;
}

const layerOf = (layer: PixelLayer | undefined, width: number, height: number, pixel: number) => {
  if (layer?.width === width && layer.height === height && layer.pixel === pixel) return layer;
  const small = document.createElement('canvas');
  Object.assign(small, { width, height });
  const big = document.createElement('canvas');
  Object.assign(big, { width: width * pixel, height: height * pixel });
  const square = document.createElement('canvas');
  square.width = square.height = pixel;
  const smallContext = small.getContext('2d');
  const bigContext = big.getContext('2d');
  const squareContext = square.getContext('2d');
  if (!smallContext || !bigContext || !squareContext) return undefined;
  squareContext.fillRect(0, 0, pixel - 1, pixel - 1);
  const gutter = bigContext.createPattern(square, 'repeat');
  if (!gutter) return undefined;
  return {
    width,
    height,
    pixel,
    image: smallContext.createImageData(width, height),
    small,
    smallContext,
    big,
    bigContext,
    gutter,
  };
};

const box = { left: 0, top: 0, right: -1, bottom: -1 };

const flushLayer = (
  context: CanvasRenderingContext2D,
  layer: PixelLayer,
  alpha: number,
  blend: GlobalCompositeOperation,
) => {
  if (box.right < box.left) return;
  const { small, smallContext, image, big, bigContext, gutter, pixel } = layer;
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
  context.globalCompositeOperation = blend;
  context.globalAlpha = alpha;
  context.drawImage(big, x, y, w, h, x, y, w, h);
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
};

const startBox = () => {
  box.left = box.top = Infinity;
  box.right = box.bottom = -1;
};

const put = (data: Uint8ClampedArray, at: number, x: number, y: number, [r, g, b]: Rgb) => {
  data[at * 4] = r;
  data[at * 4 + 1] = g;
  data[at * 4 + 2] = b;
  data[at * 4 + 3] = 255;
  if (x < box.left) box.left = x;
  if (x > box.right) box.right = x;
  if (y < box.top) box.top = y;
  if (y > box.bottom) box.bottom = y;
};

let lightLayer: PixelLayer | undefined;
let wakeLayer: PixelLayer | undefined;

const drawLight = (
  context: CanvasRenderingContext2D,
  current: Field,
  light: number,
  alpha: number,
  time: number,
  frames: number,
) => {
  const { light: lit, width, height, pixels, pixel } = current;
  if (!pixels) return;
  if (glow.intensity > 0.02 && light > 0) {
    const at = { x: glow.x / pixel, y: glow.y / pixel };
    const from = current.lightFrom ?? at;
    const radius = Math.ceil(width * 0.07 * (width < height ? 1.8 : 1));
    const reach = radius * (1 + Math.min(0.5, Math.hypot(at.x - from.x, at.y - from.y) / (radius * 1.5)));
    stampGlow(lit, from, at, reach, glow.intensity * light);
    current.lightFrom = at;
  } else current.lightFrom = undefined;
  if (!decayGlow(lit, 0.972 ** frames, 0.02)) return;
  lightLayer = layerOf(lightLayer, width, height, pixel);
  if (!lightLayer) return;
  const { data } = lightLayer.image;
  data.fill(0);
  startBox();
  const tick = (time * 14) | 0;
  for (let at = 0; at < lit.values.length; at++) {
    const level = lit.values[at] ?? 0;
    if (level <= 0) continue;
    const x = at % width;
    const y = (at / width) | 0;
    if (level * 1.2 <= threshold(x, y) * 0.9) continue;
    const r = pixels[at * 4] ?? 0;
    const g = pixels[at * 4 + 1] ?? 0;
    const b = pixels[at * 4 + 2] ?? 0;
    if (r + g + b < 30) continue;
    put(data, at, x, y, litColour(r, g, b, level, level > 0.5 && hash2(at, tick) > 0.92));
  }
  flushLayer(context, lightLayer, alpha, 'source-over');
};

const tileOf = (context: CanvasRenderingContext2D) => {
  if (tile) return tile;
  const { cells, dots, crosses } = groundTile();
  const size = cells * TILE_CELL;
  const element = document.createElement('canvas');
  element.width = element.height = size;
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
  if (!pattern) return undefined;
  tile = { pattern, size };
  return tile;
};

const drawGround = (
  context: CanvasRenderingContext2D,
  { width, height, mobile }: { width: number; height: number; mobile: boolean },
  alpha: number,
  light: number,
  time: number,
  still: boolean,
  frames: number,
) => {
  const current = fieldOf(width, height, mobile);
  if (current) {
    paintField(current, { portrait: width < height }, mobile, time);
    context.globalAlpha = alpha;
    context.drawImage(current.canvas, 0, 0, current.width * current.pixel, current.height * current.pixel);
    if (!still) drawLight(context, current, light, Math.min(1, alpha), time, frames);
  }
  const ground = tileOf(context);
  if (ground) {
    const ox = Math.round(time * 2.6) % ground.size;
    const oy = Math.round(time * 1.2) % ground.size;
    context.save();
    context.globalAlpha = alpha * 0.3;
    context.translate(ox, oy);
    context.fillStyle = ground.pattern;
    context.fillRect(-ox, -oy, width, height);
    context.restore();
  }
  const pointer = still ? undefined : { ...glow, intensity: glow.intensity * light };
  const middle = Math.min(Math.max(glow.y / height, 0), 1);
  context.globalAlpha = alpha;
  for (const line of hairlines(width, pointer)) {
    if (line.glow < 0.01) {
      context.fillStyle = css(HAIRLINE_INK, HAIRLINE);
    } else {
      const gradient = context.createLinearGradient(0, 0, 0, height);
      const base = css(HAIRLINE_INK, HAIRLINE);
      gradient.addColorStop(0, base);
      gradient.addColorStop(Math.max(0, middle - 0.28), base);
      gradient.addColorStop(middle, css(HAIRLINE_INK, Number((HAIRLINE + 0.16 * line.glow).toFixed(3))));
      gradient.addColorStop(Math.min(1, middle + 0.28), base);
      gradient.addColorStop(1, base);
      context.fillStyle = gradient;
    }
    context.fillRect(line.x - 0.5, 0, 1, height);
  }
  context.globalAlpha = 1;
};

const drawWake = (context: CanvasRenderingContext2D, time: number, frames: number) => {
  if (!wake) return;
  const { glow: track } = wake;
  wakeLit = decayGlow(track, (level) => (level > 1 ? 0.952 : 0.935) ** frames, 0.03);
  if (!wakeLit) return;
  wakeLayer = layerOf(wakeLayer, track.width, track.height, WAKE_PIXEL);
  if (!wakeLayer) return;
  const { data } = wakeLayer.image;
  data.fill(0);
  startBox();
  const tick = (time * 12) | 0;
  for (let at = 0; at < track.values.length; at++) {
    const level = track.values[at] ?? 0;
    if (level <= 0) continue;
    const x = at % track.width;
    const y = (at / track.width) | 0;
    if (level * 1.25 <= threshold(x, y) * 0.9) continue;
    put(data, at, x, y, wakeColour(x, y, level, time, level > 0.4 && hash2(at, tick) > 0.95));
  }
  flushLayer(context, wakeLayer, 1, 'lighter');
};

const draw = (time: number) => {
  const element = canvas.value;
  const context = element?.getContext('2d');
  if (!element || !context) return;
  const { width, height } = size;
  if (element.width !== width || element.height !== height) Object.assign(element, { width, height });
  if (drawn) context.clearRect(0, 0, width, height);
  drawn = false;
  if (!width || !height) return;
  context.imageSmoothingEnabled = false;

  const still = reduced.value;
  const clock = still ? 0 : time;
  const frames = Math.min(Math.max((time - lastTime) * 60, 0), 6);
  lastTime = time;
  glow = followPointer(glow, still ? undefined : target, frames);
  const geometry = stageGeometry(width, height);
  const ground = groundLevel(stages, frame, progress);
  const alpha = Math.min(1, ground.level * 1.25);
  if (alpha > 0.01) {
    drawGround(context, geometry, alpha, ground.light, clock, still, frames);
    drawn = true;
  }
  if (still) return;

  const columns = Math.ceil(width / WAKE_PIXEL);
  const rows = Math.ceil(height / WAKE_PIXEL);
  if (wake?.glow.width !== columns || wake.glow.height !== rows) wake = { glow: createGlow(columns, rows) };
  const { x, lead } = stageMotion(stages, settled.value, frame, progress, geometry, still);
  if (lead && lead.alpha > 0.1 && ground.wake > 0) {
    const at = {
      x: (x + lead.x * geometry.unit) / WAKE_PIXEL,
      y: (geometry.middle + lead.y * geometry.unit) / WAKE_PIXEL,
    };
    stampWake(wake, at, ground.wake * lead.alpha, time, ground.rest);
    wakeLit = true;
  } else wake.last = undefined;
  if (wakeLit) {
    drawWake(context, time, frames);
    drawn = true;
  }
};

const loop = (now: number) => {
  looping = reduced.value ? 0 : requestAnimationFrame(loop);
  draw(now / 1000);
};

const redraw = () => {
  if (!looping) looping = requestAnimationFrame(loop);
};

defineExpose({ draw: () => draw(performance.now() / 1000) });

const point = (event: PointerEvent) => {
  const box = canvas.value?.getBoundingClientRect();
  target =
    box && event.pointerType !== 'touch' ? { x: event.clientX - box.left, y: event.clientY - box.top } : undefined;
};

const unpoint = () => {
  target = undefined;
};

watch(() => [stages, frame, progress, reduced.value], redraw);

let resizing: ResizeObserver | undefined;

onMounted(() => {
  resizing = new ResizeObserver(([entry]) => {
    size.width = Math.round(entry?.contentRect.width ?? 0);
    size.height = Math.round(entry?.contentRect.height ?? 0);
    redraw();
  });
  if (canvas.value) resizing.observe(canvas.value);
  window.addEventListener('pointermove', point, { passive: true });
  document.documentElement.addEventListener('pointerleave', unpoint);
  window.addEventListener('blur', unpoint);
  redraw();
});

onUnmounted(() => {
  cancelAnimationFrame(looping);
  resizing?.disconnect();
  window.removeEventListener('pointermove', point);
  document.documentElement.removeEventListener('pointerleave', unpoint);
  window.removeEventListener('blur', unpoint);
});
</script>

<template>
  <canvas
    ref="canvas"
    aria-hidden="true"
    class="gl-pointer-events-none gl-absolute gl-inset-0 gl-size-full mix-blend-screen [image-rendering:pixelated] forced-colors:gl-hidden"
  />
</template>
