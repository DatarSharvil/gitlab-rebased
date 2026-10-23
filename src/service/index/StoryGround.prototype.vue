<script setup lang="ts">
// PROTOTYPE, throwaway: the cover's ground behind sign-in and gather, plus a run's points of light.
import { onMounted, onUnmounted, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '~/web/components/composables/useReducedMotion';
import { coverStage } from '~/web/index/frames/coverStage';
import { groundLayers } from '~/web/index/groundLayers';
import { type FrameStage, type GridPoint, stageCells, stageGeometry } from '~/web/index/stage';
import type { StageMotion } from '~/web/index/stageTween';
import type { Layer } from '~/web/index/storyPainter';
import { stagePhases } from '~/web/index/timeline';
import { dimsFor, type Gathering, heldStill, storyLights } from './storyLights.prototype';

const { gathering } = defineProps<{ gathering: Gathering }>();

const box = useTemplateRef<HTMLElement>('box');
const groundCanvas = useTemplateRef<HTMLCanvasElement>('groundCanvas');
const lightsCanvas = useTemplateRef<HTMLCanvasElement>('lightsCanvas');
const reduced = useReducedMotion();

const STAGES: readonly FrameStage[] = [coverStage(stageCells(0))];
const NO_WAKE: StageMotion = { phases: stagePhases(0), x: 0, landings: [], lead: undefined };
const DIMMED = 0.45;

const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });
const ground = groundLayers(canvasOf);
const lights = storyLights();

let pointer: GridPoint | undefined;
let looping = 0;
let last: number | undefined;
let drift = 0;
let dim = 0;

const paint = (canvas: HTMLCanvasElement, width: number, height: number, ratio: number, layers: readonly Layer[]) => {
  const context = canvas.getContext('2d');
  if (!context) return;
  const backing = { width: Math.round(width * ratio), height: Math.round(height * ratio) };
  if (canvas.width !== backing.width || canvas.height !== backing.height) Object.assign(canvas, backing);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  for (const { alpha = 1, blend = 'source-over', draw } of layers) {
    context.globalAlpha = alpha;
    context.globalCompositeOperation = blend;
    draw(context);
  }
};

const draw = (now: number) => {
  const element = box.value;
  const groundElement = groundCanvas.value;
  const lightsElement = lightsCanvas.value;
  if (!element || !groundElement || !lightsElement) return;
  const still = reduced.value;
  const held = heldStill(gathering);
  const passed = last === undefined ? 0 : Math.min(now - last, 0.1);
  last = now;
  if (!held && !still) drift += passed;
  const target = dimsFor(gathering) ? 1 : 0;
  dim = still ? target : dim + (target - dim) * (1 - 0.94 ** (passed * 60));
  groundElement.style.opacity = String(1 - DIMMED * dim);

  const { clientWidth: width, clientHeight: height } = element;
  const geometry = stageGeometry(width, height);
  const scene = {
    stages: STAGES,
    frame: 0,
    progress: dim,
    width,
    height,
    ratio: 1,
    time: still ? 0 : drift,
    still,
    forced: false,
    pointer: held ? undefined : pointer,
  };
  paint(groundElement, width, height, 1, ground(scene, geometry, NO_WAKE));
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  paint(lightsElement, width, height, ratio, [
    { draw: (context) => lights(context, geometry, gathering, { now, drift, still }) },
  ]);
};

const loop = (now: number) => {
  looping = reduced.value ? 0 : requestAnimationFrame(loop);
  draw(now / 1000);
};

const redraw = () => {
  if (!looping) looping = requestAnimationFrame(loop);
};

const point = (event: PointerEvent) => {
  const at = box.value?.getBoundingClientRect();
  pointer = at && event.pointerType !== 'touch' ? { x: event.clientX - at.left, y: event.clientY - at.top } : undefined;
};

const unpoint = () => {
  pointer = undefined;
};

watch(() => [gathering, reduced.value], redraw);

let resizing: ResizeObserver | undefined;

onMounted(() => {
  resizing = new ResizeObserver(redraw);
  if (box.value) resizing.observe(box.value);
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
  <div class="gl-pointer-events-none gl-absolute gl-inset-0" aria-hidden="true">
    <div ref="box" class="gl-sticky gl-top-0 gl-h-svh forced-colors:gl-hidden">
      <canvas
        ref="groundCanvas"
        class="gl-absolute gl-inset-0 gl-size-full mix-blend-screen [image-rendering:pixelated]"
      />
      <canvas ref="lightsCanvas" class="gl-absolute gl-inset-0 gl-size-full" />
    </div>
  </div>
</template>
