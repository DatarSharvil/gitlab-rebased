<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import { paintArt } from '../components/readerCard/emblemFrames';
import '../components/readerCard/emblemMotion.css';
import { useEmblemLoop } from '../components/readerCard/useEmblemLoop';
import type { ArchetypeKey } from '../index/archetype';
import { CARD_MOTION } from '../index/game/end/cardMotion';

const { archetype } = defineProps<{ archetype: ArchetypeKey }>();

const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const wrap = useTemplateRef<HTMLDivElement>('wrap');
const reduced = useReducedMotion();
const foil = ref({ x: '50%', y: '50%' });
const touched = ref(false);

const { stage } = useEmblemLoop({
  target: wrap,
  intro: true,
  paint: (t, build) => {
    if (canvas.value) paintArt(canvas.value, archetype, CARD_MOTION.liveSize, t, build);
  },
});

const foilTo = (event: PointerEvent) => {
  const element = wrap.value;
  if (!element || reduced.value) return;
  const r = element.getBoundingClientRect();
  foil.value = {
    x: `${((event.clientX - r.left) / r.width) * 100}%`,
    y: `${((event.clientY - r.top) / r.height) * 100}%`,
  };
};
</script>

<template>
  <div
    ref="wrap"
    :class="['emblem', { touch: touched }]"
    @pointermove="foilTo"
    @pointerdown="touched = true"
    @pointerleave="touched = false"
  >
    <div :class="['emblem-shimmer', 'art', stage]">
      <canvas ref="canvas" :width="CARD_MOTION.liveSize" :height="CARD_MOTION.liveSize" aria-hidden="true" />
      <div class="emblem-foil" aria-hidden="true" :style="{ '--fx': foil.x, '--fy': foil.y }" />
    </div>
  </div>
</template>

<style scoped>
.emblem {
  width: 100%;
}
.art {
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.35);
}
.art canvas {
  display: block;
  width: 100%;
  height: auto;
}
.emblem:hover .emblem-foil,
.emblem.touch .emblem-foil {
  opacity: 1;
}
</style>
