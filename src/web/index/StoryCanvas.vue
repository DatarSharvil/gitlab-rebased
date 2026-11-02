<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue';
import type { Gathering } from './meter';
import type { FrameStage, GridPoint } from './stage';
import { storyPainter } from './storyPainter';
import { useStoryLoop } from './useStoryLoop';

const {
  stages,
  frame,
  progress,
  gathering = undefined,
} = defineProps<{
  stages: readonly (FrameStage | undefined)[];
  frame: number;
  progress: number;
  gathering?: Gathering;
}>();

const ground = useTemplateRef<HTMLCanvasElement>('ground');
const stage = useTemplateRef<HTMLCanvasElement>('stage');
const label = computed(() => stages[frame]?.label ?? '');

let paint: ReturnType<typeof storyPainter> | undefined;
let forcedColours: MediaQueryList | undefined;

const draw = (time: number, pointer: GridPoint | undefined): boolean => {
  const element = stage.value;
  if (!element || !paint) return false;
  forcedColours ??= window.matchMedia('(forced-colors: active)');
  return paint({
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
    gathering,
  });
};

const reduced = useStoryLoop(stage, draw, () => [stages, frame, progress, gathering]);

onMounted(() => {
  if (ground.value && stage.value) {
    paint = storyPainter({ ground: ground.value, stage: stage.value }, (width, height) =>
      Object.assign(document.createElement('canvas'), { width, height }),
    );
  }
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
