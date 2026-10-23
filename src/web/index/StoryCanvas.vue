<script setup lang="ts">
import { computed, onMounted, onUnmounted, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import type { FrameStage, GridPoint } from './stage';
import { storyPainter } from './storyPainter';

const { stages, frame, progress } = defineProps<{
  stages: readonly (FrameStage | undefined)[];
  frame: number;
  progress: number;
}>();

const ground = useTemplateRef<HTMLCanvasElement>('ground');
const stage = useTemplateRef<HTMLCanvasElement>('stage');
const reduced = useReducedMotion();
const label = computed(() => stages[frame]?.label ?? '');

let paint: ReturnType<typeof storyPainter> | undefined;
let pointer: GridPoint | undefined;
let forcedColours: MediaQueryList | undefined;
let looping = 0;

const draw = (time: number) => {
  const element = stage.value;
  if (!element || !paint) return;
  forcedColours ??= window.matchMedia('(forced-colors: active)');
  paint({
    stages,
    frame,
    progress,
    width: element.clientWidth,
    height: element.clientHeight,
    ratio: Math.min(2, window.devicePixelRatio || 1),
    time,
    still: reduced.value,
    forced: forcedColours.matches,
    pointer,
  });
};

const loop = (now: number) => {
  looping = reduced.value ? 0 : requestAnimationFrame(loop);
  draw(now / 1000);
};

const redraw = () => {
  if (!looping) looping = requestAnimationFrame(loop);
};

const point = (event: PointerEvent) => {
  const box = stage.value?.getBoundingClientRect();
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
  if (ground.value && stage.value) {
    paint = storyPainter({ ground: ground.value, stage: stage.value }, (width, height) =>
      Object.assign(document.createElement('canvas'), { width, height }),
    );
  }
  resizing = new ResizeObserver(redraw);
  if (stage.value) resizing.observe(stage.value);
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
  <div class="gl-pointer-events-none gl-absolute gl-inset-0 gl-z-1 mix-blend-screen">
    <div class="gl-sticky gl-top-0 gl-h-svh">
      <canvas
        ref="ground"
        aria-hidden="true"
        class="gl-absolute gl-inset-0 gl-size-full [image-rendering:pixelated] forced-colors:gl-hidden"
      />
    </div>
  </div>
  <div class="gl-pointer-events-none gl-absolute gl-inset-0 gl-z-1">
    <div class="gl-sticky gl-top-0 gl-h-svh">
      <canvas
        ref="stage"
        class="gl-absolute gl-inset-0 gl-size-full"
        :role="label ? 'img' : undefined"
        :aria-label="label || undefined"
        :aria-hidden="label ? undefined : 'true'"
      />
    </div>
  </div>
</template>
