<script setup lang="ts">
import { onMounted, onUnmounted, useTemplateRef } from 'vue';
import type { GridPoint } from '~/web/index/stage';
import { useStoryLoop } from '~/web/index/useStoryLoop';
import { newGround } from './newGround';
import { dims, type Gathering } from './storyLights';
import './newTheme.css';

const { gathering, mode = 'service' } = defineProps<{
  gathering: Gathering;
  mode?: 'service' | 'dashboard' | 'story';
}>();

const ground = useTemplateRef<HTMLCanvasElement>('ground');
const pointer = useTemplateRef<HTMLCanvasElement>('pointer');
const lights = useTemplateRef<HTMLCanvasElement>('lights');

const FINE = '(hover: hover) and (pointer: fine)';
const canvasOf = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });
const painter = newGround(canvasOf);

let mouse: GridPoint | undefined;

const point = (event: PointerEvent) => {
  const box = lights.value?.getBoundingClientRect();
  mouse =
    box && event.pointerType === 'mouse' && window.matchMedia(FINE).matches
      ? { x: event.clientX - box.left, y: event.clientY - box.top }
      : undefined;
};

const unpoint = () => {
  mouse = undefined;
};

const reduced = useStoryLoop(
  lights,
  (now) => {
    if (!ground.value || !pointer.value || !lights.value) return;
    painter.paint(
      { ground: ground.value, pointer: pointer.value, lights: lights.value },
      { gathering, now, still: reduced.value, pointer: mouse, roadless: mode === 'dashboard', lightless: mode === 'story' },
    );
  },
  () => gathering,
);

onMounted(() => {
  window.addEventListener('pointermove', point, { passive: true });
  document.documentElement.addEventListener('pointerleave', unpoint);
  void document.fonts?.ready.then(painter.rebuild);
});

onUnmounted(() => {
  window.removeEventListener('pointermove', point);
  document.documentElement.removeEventListener('pointerleave', unpoint);
});
</script>

<template>
  <div
    aria-hidden="true"
    class="rb-ground"
    :data-mode="mode"
    :data-dim="(mode === 'service' && dims(gathering)) || undefined"
    :data-side="dims(gathering) ? 'left' : undefined"
  >
    <div class="rb-stage">
      <canvas ref="ground" class="rb-canvas" data-k="ground" />
      <div class="rb-veil centre" />
      <div class="rb-veil left" />
      <div class="rb-veil dim" />
      <canvas ref="pointer" class="rb-canvas" data-k="pointer" />
      <canvas ref="lights" class="rb-canvas" data-k="lights" />
      <div class="rb-crt" />
    </div>
  </div>
</template>
