<script setup lang="ts">
import { onMounted, onUnmounted, useTemplateRef, watch } from 'vue';
import { type BlockScene, UNLIT_COLOUR } from './blockLayer';

const { blocks, label } = defineProps<BlockScene>();

const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
let frame = 0;
let resizing: ResizeObserver | undefined;
let theming: MutationObserver | undefined;
const colours = new Map<string, string>();

const draw = () => {
  frame = 0;
  const element = canvas.value;
  const context = element?.getContext('2d');
  if (!element || !context) return;
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(element.clientWidth * ratio);
  const height = Math.round(element.clientHeight * ratio);
  if (element.width !== width || element.height !== height) Object.assign(element, { width, height });
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, element.clientWidth, element.clientHeight);
  const colour = (token: string) => {
    let resolved = colours.get(token);
    if (resolved === undefined) {
      resolved = getComputedStyle(element).getPropertyValue(token).trim();
      colours.set(token, resolved);
    }
    return resolved;
  };
  const unlit = colour(UNLIT_COLOUR);
  for (const { x, y, size, colour: lit, lit: share, opacity } of blocks) {
    if (opacity <= 0) continue;
    context.globalAlpha = opacity;
    context.fillStyle = unlit;
    context.fillRect(x, y, size, size);
    if (share > 0) {
      context.globalAlpha = opacity * share;
      context.fillStyle = colour(lit);
      context.fillRect(x, y, size, size);
    }
  }
  context.globalAlpha = 1;
};

const redraw = () => {
  if (!frame) frame = requestAnimationFrame(draw);
};

const drawNow = () => {
  cancelAnimationFrame(frame);
  draw();
};

const retheme = () => {
  colours.clear();
  redraw();
};

defineExpose({ draw: drawNow });

watch(() => blocks, redraw);

onMounted(() => {
  resizing = new ResizeObserver(redraw);
  if (canvas.value) resizing.observe(canvas.value);
  // The theme is a class on <html>, which re-renders nothing that the canvas could watch.
  theming = new MutationObserver(retheme);
  theming.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  redraw();
});

onUnmounted(() => {
  cancelAnimationFrame(frame);
  resizing?.disconnect();
  theming?.disconnect();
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
