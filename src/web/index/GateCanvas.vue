<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import { GATE_FIELD } from '../layouts/sharedElements';
import { drawGate, type GateLogin, gateLogin } from './game/gate';
import { type CanvasOf, contextOf } from './game/kitDither';
import { cssSize, fitView as fitted } from './game/view';

const root = useTemplateRef<HTMLElement>('root');
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const size = ref({ width: '0px', height: '0px' });
const reduced = useReducedMotion();

let gate: GateLogin | undefined;
let looping = 0;
let resizing: ResizeObserver | undefined;

const canvasOf: CanvasOf = (width, height) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

const fitView = () => {
  const element = root.value;
  const target = canvas.value;
  if (!element || !target) return;
  const view = fitted(element);
  if (gate?.W === view.W && gate.H === view.H) return;
  target.width = view.W;
  target.height = view.H;
  size.value = cssSize(view);
  gate = gateLogin(canvasOf, view.W, view.H);
};

const draw = (now: number) => {
  const target = canvas.value;
  if (!target || !gate) return;
  drawGate(contextOf(target), gate, { T: now / 1000, still: reduced.value });
};

const loop = (now: number) => {
  draw(now);
  looping = reduced.value ? 0 : requestAnimationFrame(loop);
};

const redraw = () => {
  fitView();
  if (!looping) looping = requestAnimationFrame(loop);
};

watch(reduced, redraw);

onMounted(() => {
  resizing = new ResizeObserver(redraw);
  if (root.value) resizing.observe(root.value);
  redraw();
});

onUnmounted(() => {
  cancelAnimationFrame(looping);
  resizing?.disconnect();
});
</script>

<template>
  <div ref="root" class="gate-canvas" :style="{ viewTransitionName: GATE_FIELD }" aria-hidden="true">
    <canvas ref="canvas" :style="size" />
  </div>
</template>

<style scoped>
.gate-canvas {
  position: sticky;
  top: 0;
  height: 100svh;
  margin-bottom: -100svh;
  overflow: hidden;
  pointer-events: none;
  background: #0f0e13;
}
canvas {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: block;
  image-rendering: pixelated;
}
</style>
