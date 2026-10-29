<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import { coverStage } from '~/web/index/frames/coverStage';
import { groundLayers } from '~/web/index/groundLayers';
import { type GridPoint, stageGeometry } from '~/web/index/stage';
import type { StageMotion } from '~/web/index/stageTween';
import { canvasSurface } from '~/web/index/storyPainter';
import { SETTLED } from '~/web/index/timeline';
import { useStoryLoop } from '~/web/index/useStoryLoop';
import NewStoryGround from './NewStoryGround.vue';
import { dims, type Gathering, held, lightsLayers, storyLights } from './storyLights';
import type { Treatment } from './treatment';

const { gathering, treatment = 'today' } = defineProps<{ gathering: Gathering; treatment?: Treatment }>();

const ground = useTemplateRef<HTMLCanvasElement>('ground');
const lights = useTemplateRef<HTMLCanvasElement>('lights');

const STAGES = [coverStage()];
const NO_WAKE: StageMotion = { phases: SETTLED, x: 0, head: undefined };
const DIMMED = 0.45;

const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });
const groundOf = groundLayers(canvasOf);
const lightsOf = storyLights();
const opacity = ref(1);

let paint: { ground: ReturnType<typeof canvasSurface>; lights: ReturnType<typeof canvasSurface> } | undefined;
let painted: HTMLCanvasElement | undefined;
let last: number | undefined;
let drift = 0;
let dim = 0;

const draw = (now: number, pointer: GridPoint | undefined) => {
  const element = lights.value;
  if (!element || !ground.value) return;
  if (!paint || painted !== element) paint = { ground: canvasSurface(ground.value), lights: canvasSurface(element) };
  painted = element;
  const surfaces = paint;
  const still = reduced.value;
  const passed = last === undefined ? 0 : Math.min(now - last, 0.1);
  last = now;
  if (!held(gathering) && !still) drift += passed;
  const target = dims(gathering) ? 1 : 0;
  dim = still ? target : dim + (target - dim) * (1 - 0.94 ** (passed * 60));
  opacity.value = 1 - DIMMED * dim;

  const { clientWidth: width, clientHeight: height } = element;
  const geometry = stageGeometry(width, height);
  const scene = {
    stages: STAGES,
    frame: 0,
    progress: dim,
    width,
    height,
    ratio: 1,
    time: drift,
    still,
    forced: false,
    pointer: held(gathering) ? undefined : pointer,
  };
  surfaces.ground(width, height, 1, groundOf(scene, geometry, NO_WAKE));
  const drawn = lightsOf(geometry, gathering, { now, drift, still });
  surfaces.lights(width, height, Math.min(2, window.devicePixelRatio || 1), lightsLayers(geometry, drawn, still));
};

const reduced = useStoryLoop(lights, draw, () => gathering);
</script>

<template>
  <NewStoryGround v-if="treatment === 'new'" :gathering="gathering" />
  <div v-else aria-hidden="true" class="forced-colors:gl-hidden">
    <div class="gl-pointer-events-none gl-absolute gl-inset-0 gl-z-1 mix-blend-screen" :style="{ opacity }">
      <div class="gl-sticky gl-top-0 gl-h-svh">
        <canvas ref="ground" class="gl-absolute gl-inset-0 gl-size-full [image-rendering:pixelated]" />
      </div>
    </div>
    <div class="gl-pointer-events-none gl-absolute gl-inset-0 gl-z-1">
      <div class="gl-sticky gl-top-0 gl-h-svh">
        <canvas ref="lights" class="gl-absolute gl-inset-0 gl-size-full" />
      </div>
    </div>
  </div>
</template>
