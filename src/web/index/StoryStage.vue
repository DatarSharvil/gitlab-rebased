<script setup lang="ts">
import { computed, onMounted, onUnmounted, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import { DOT_INK, DOT_SIZE, dotGrid, dotGridLevel, dotOffset } from './dotGrid';
import { BG, css, MONO, MUTED_INK, type Rgb, WHITE } from './palette';
import {
  breath,
  type CellTarget,
  type FrameStage,
  lerp,
  type StageGeometry,
  type StageKey,
  type StageMark,
  smooth,
  smoother,
  stageClears,
  stageGeometry,
  stageHaste,
  stagePulses,
  stageView,
} from './stage';
import { rng } from './stageLayouts';
import {
  blendCells,
  type LeadState,
  RING_SIZE,
  type StageMotion,
  settledCells,
  stageMotion,
  threadOf,
} from './stageTween';

const { stages, frame, progress } = defineProps<{
  stages: readonly (FrameStage | undefined)[];
  frame: number;
  progress: number;
}>();

const CORE = css(BG);
const WHITE_INK = css(WHITE);
const GRAIN_TILE = 32;
const GRAIN_ALPHA = 0.42;

const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const reduced = useReducedMotion();
const label = computed(() => stages[frame]?.label ?? '');

const settled = computed(() => stages.map(settledCells));
const faded = computed(() => settled.value.map((cells) => cells?.map((cell) => ({ ...cell, alpha: 0 }))));

const placing: CellTarget[] = [];
const blended: CellTarget[] = [];
let trailX = new Float32Array(0);
let trailY = new Float32Array(0);
let speedX = new Float32Array(0);
let speedY = new Float32Array(0);
let primed = false;
let looping = 0;
let grain: CanvasPattern | null = null;
const colours = new Map<number, string>();
let pointer: { x: number; y: number } | undefined;
let forcedColours: MediaQueryList | undefined;
let dots: { width: number; height: number; at: { x: number; y: number }[] } | undefined;

const quarter = (value: number) => (value > 251 ? 255 : Math.max(0, value | 0) & ~3);
const rgb = ([r, g, b]: Rgb) => {
  const key = (quarter(r) << 16) | (quarter(g) << 8) | quarter(b);
  let colour = colours.get(key);
  if (!colour) {
    colour = `rgb(${quarter(r)},${quarter(g)},${quarter(b)})`;
    colours.set(key, colour);
  }
  return colour;
};

const grainOf = (context: CanvasRenderingContext2D) => {
  const tile = document.createElement('canvas');
  tile.width = tile.height = GRAIN_TILE;
  const tileContext = tile.getContext('2d');
  if (!tileContext) return null;
  const image = tileContext.createImageData(GRAIN_TILE, GRAIN_TILE);
  const draw = rng(31);
  for (let index = 0; index < image.data.length; index += 4) {
    const value = draw();
    const light = value < 0.5;
    image.data.fill(light ? 255 : 0, index, index + 3);
    image.data[index + 3] = light ? Math.floor(value * 2 * 150) : Math.floor((value - 0.5) * 2 * 120);
  }
  tileContext.putImageData(image, 0, 0);
  return context.createPattern(tile, 'repeat');
};

type Draw = { context: CanvasRenderingContext2D; geometry: StageGeometry; x: number };

const drawCells = ({ context, geometry, x: cx }: Draw, cells: readonly CellTarget[], still: boolean) => {
  if (trailX.length !== cells.length) {
    trailX = new Float32Array(cells.length);
    trailY = new Float32Array(cells.length);
    speedX = new Float32Array(cells.length);
    speedY = new Float32Array(cells.length);
    primed = false;
  }
  cells.forEach((cell, index) => {
    const x = cx + cell.x * geometry.unit;
    const y = geometry.middle + cell.y * geometry.unit;
    const size = geometry.cell * cell.scale;
    const jumped = !primed || Math.abs(x - (trailX[index] ?? x)) > 300 || Math.abs(y - (trailY[index] ?? y)) > 300;
    const vx = jumped ? 0 : lerp(speedX[index] ?? 0, x - (trailX[index] ?? x), 0.4);
    const vy = jumped ? 0 : lerp(speedY[index] ?? 0, y - (trailY[index] ?? y), 0.4);
    speedX[index] = vx;
    speedY[index] = vy;
    trailX[index] = x;
    trailY[index] = y;
    if (cell.alpha < 0.01 || size < 0.5) return;
    context.fillStyle = rgb(cell.colour);
    const speed = Math.hypot(vx, vy);
    if (!still && cell.alpha > 0.05 && speed > 0.7) {
      const ghosts = Math.min(4, 1 + Math.floor(speed / (geometry.cell * 0.16)));
      for (let ghost = 1; ghost <= ghosts; ghost++) {
        context.globalAlpha = cell.alpha * 0.24 * (1 - ghost / (ghosts + 1));
        context.fillRect(x - vx * ghost * 2.2 - size / 2, y - vy * ghost * 2.2 - size / 2, size, size);
      }
    }
    context.globalAlpha = cell.alpha;
    context.fillRect(x - size / 2, y - size / 2, size, size);
    if (size > 6) {
      context.fillStyle = CORE;
      const core = size * 0.2;
      context.fillRect(x - core / 2, y - core / 2, core, core);
    }
  });
  primed = true;
  context.globalAlpha = 1;
};

const drawDots = ({ context, geometry }: Draw, offset: number, level: number) => {
  if (dots?.width !== geometry.width || dots.height !== geometry.height) {
    dots = { width: geometry.width, height: geometry.height, at: dotGrid(geometry, 0) };
  }
  context.fillStyle = DOT_INK;
  context.globalAlpha = level;
  for (const dot of dots.at) context.fillRect(dot.x + offset, dot.y, DOT_SIZE, DOT_SIZE);
  context.globalAlpha = 1;
};

const drawGrain = ({ context, geometry, x }: Draw) => {
  grain ??= grainOf(context);
  if (!grain) return;
  const reach = geometry.unit * 14.2 * 1.15;
  context.globalCompositeOperation = 'source-atop';
  context.globalAlpha = GRAIN_ALPHA;
  context.fillStyle = grain;
  context.fillRect(x - reach, geometry.middle - reach, reach * 2, reach * 2);
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
};

const fontOf = (px: number, weight = 400) => `${weight} ${px}px ${MONO}`;

const drawMarks = ({ context, geometry, x: cx }: Draw, marks: readonly StageMark[]) => {
  for (const mark of marks) {
    if (mark.alpha < 0.01) continue;
    const x = cx + mark.x * geometry.unit;
    const y = geometry.middle + mark.y * geometry.unit;
    context.globalAlpha = mark.alpha;
    context.fillStyle = rgb(mark.colour);
    if (mark.kind === 'text') {
      context.font = fontOf(mark.px, mark.weight);
      context.textAlign = mark.align ?? 'left';
      context.textBaseline = 'alphabetic';
      context.fillText(mark.text, x, y);
    } else if (mark.kind === 'outline') {
      const size = mark.size * geometry.cell;
      context.strokeStyle = rgb(mark.colour);
      context.lineWidth = 1.2;
      context.strokeRect(x - size / 2, y - size / 2, size, size);
    } else if (mark.kind === 'circle') {
      context.beginPath();
      context.arc(x, y, (mark.size * geometry.cell) / 2, 0, 2 * Math.PI);
      context.fill();
    } else {
      const size = mark.size * geometry.cell;
      context.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }
  context.globalAlpha = 1;
};

const drawKey = ({ context, geometry, x: cx }: Draw, key: StageKey, alpha: number) => {
  if (alpha < 0.02) return;
  const px = geometry.mobile ? 9 : 11;
  const left = geometry.mobile ? 16 : cx + (key.x ?? -8.4) * geometry.unit;
  context.font = fontOf(px);
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  key.lines.forEach(({ text, swatch }, line) => {
    const y = geometry.middle + key.y * geometry.unit + line * px * 2;
    let x = left;
    context.globalAlpha = alpha;
    if (swatch) {
      context.fillStyle = rgb(swatch.colour);
      if (swatch.shape === 'circle') {
        context.beginPath();
        context.arc(x + px / 2, y, px / 2, 0, 2 * Math.PI);
        context.fill();
      } else context.fillRect(x, y - px / 2, px, px);
      x += px + 8;
    }
    context.fillStyle = rgb(MUTED_INK);
    context.fillText(text, x, y);
  });
  context.globalAlpha = 1;
};

const drawLead = ({ context, geometry, x: cx }: Draw, lead: LeadState, still: boolean) => {
  const at = (point: { x: number; y: number }) => ({
    x: cx + point.x * geometry.unit,
    y: geometry.middle + point.y * geometry.unit,
  });
  const { x, y } = at(lead);
  context.fillStyle = rgb(lead.colour);
  if (!still) {
    for (const ghost of lead.tail) {
      const tail = at(ghost);
      const size = Math.max(3, ghost.size * geometry.cell);
      context.globalAlpha = ghost.alpha * lead.alpha;
      context.fillRect(tail.x - size / 2, tail.y - size / 2, size, size);
    }
  }
  const size = lead.size * geometry.cell;
  context.globalAlpha = lead.alpha;
  context.fillRect(x - size / 2, y - size / 2, size, size);
  context.fillStyle = CORE;
  context.fillRect(x - size * 0.1, y - size * 0.1, size * 0.2, size * 0.2);
  context.strokeStyle = WHITE_INK;
  context.lineWidth = 1.2;
  const ring = RING_SIZE * geometry.cell;
  context.globalAlpha = lead.ring * lead.alpha;
  context.strokeRect(x - ring / 2, y - ring / 2, ring, ring);
  if (lead.pulse && !still) {
    const pulse = lead.pulse.size * geometry.cell;
    context.globalAlpha = lead.pulse.alpha * lead.alpha;
    context.strokeRect(x - pulse / 2, y - pulse / 2, pulse, pulse);
  }
  context.globalAlpha = 1;
};

const drawThread = ({ context, geometry, x: cx }: Draw, landings: StageMotion['landings'], hop: number) => {
  context.fillStyle = WHITE_INK;
  for (const { dots, alpha } of threadOf(landings, frame, hop, geometry.unit)) {
    context.globalAlpha = alpha;
    for (const dot of dots) {
      context.fillRect(cx + dot.x * geometry.unit - 1.2, geometry.middle + dot.y * geometry.unit - 1.2, 2.4, 2.4);
    }
  }
  context.globalAlpha = 1;
};

const clearStage = (context: CanvasRenderingContext2D, width: number, height: number, gone: number) => {
  context.globalCompositeOperation = 'destination-out';
  context.globalAlpha = gone;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
};

const draw = (time: number) => {
  const element = canvas.value;
  const context = element?.getContext('2d');
  if (!element || !context) return;
  const width = element.clientWidth;
  const height = element.clientHeight;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  if (element.width !== Math.round(width * ratio) || element.height !== Math.round(height * ratio)) {
    Object.assign(element, { width: Math.round(width * ratio), height: Math.round(height * ratio) });
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  const still = reduced.value;
  const geometry = stageGeometry(width, height);
  const motion = stageMotion(stages, settled.value, frame, progress, geometry, still);
  const { hop, arrive, action } = motion.phases;
  const { x, landings, lead } = motion;
  const current = stages[frame];
  const previous = stages[frame - 1];
  const view: Draw = { context, geometry, x };

  forcedColours ??= window.matchMedia('(forced-colors: active)');
  const dotted = forcedColours.matches ? 0 : dotGridLevel(stages, frame, progress);
  if (dotted > 0.01) drawDots(view, dotOffset(geometry, x, still ? 0 : time), dotted);
  current?.place(action, placing, still ? undefined : time);
  const target = current ? placing : faded.value[frame - 1];
  if (target)
    drawCells(view, blendCells(settled.value[frame - 1], target, arrive, blended, stageHaste(current)), still);
  if (target?.length) drawGrain(view);
  if (current?.marks) {
    const at = stageView(geometry, width, x, current.side, pointer);
    drawMarks(view, current.marks({ arrive, action, time: still ? 0 : time, mobile: geometry.mobile, view: at }));
  }
  if (current?.key) drawKey(view, current.key, smoother((arrive - 0.5) / 0.5));
  if (previous?.key && previous.key !== current?.key) drawKey(view, previous.key, 1 - smooth(arrive / 0.35));
  if (!still) drawThread(view, landings, hop);
  const depth = still ? 0 : stagePulses(current) ? 1 : stagePulses(previous) ? 1 - smooth(hop) : 0;
  const swell = 1 + (breath(time) - 1) * depth;
  if (lead && lead.alpha > 0.01) drawLead(view, { ...lead, size: lead.size * swell }, still);
  if (stageClears(current)) clearStage(context, width, height, smooth(hop));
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
  pointer =
    box && event.pointerType !== 'touch' ? { x: event.clientX - box.left, y: event.clientY - box.top } : undefined;
  redraw();
};

const unpoint = () => {
  pointer = undefined;
  redraw();
};

watch(() => [stages, frame, progress, reduced.value], redraw);

let resizing: ResizeObserver | undefined;

onMounted(() => {
  resizing = new ResizeObserver(redraw);
  if (canvas.value) resizing.observe(canvas.value);
  window.addEventListener('pointermove', point, { passive: true });
  document.documentElement.addEventListener('pointerleave', unpoint);
  redraw();
});

onUnmounted(() => {
  cancelAnimationFrame(looping);
  resizing?.disconnect();
  window.removeEventListener('pointermove', point);
  document.documentElement.removeEventListener('pointerleave', unpoint);
});
</script>

<template>
  <canvas
    ref="canvas"
    class="gl-pointer-events-none gl-absolute gl-inset-0 gl-size-full"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
  />
</template>
