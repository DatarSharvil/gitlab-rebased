<script setup lang="ts">
import { computed } from 'vue';
import { useReducedMotion } from '../../../components/composables/useReducedMotion';
import { shownProgress } from '../frameProgress';
import { figureAt, figureWidth, formatFigure } from './frameFigure';

const { value, progress } = defineProps<{ value: number; progress: number }>();

const reducedMotion = useReducedMotion();

const counted = computed(() => formatFigure(figureAt(value, shownProgress(progress, reducedMotion.value))));
</script>

<template>
  <p class="frame-figure gl-m-0" :style="{ '--frame-figure-width': figureWidth(value) }">
    <span class="gl-sr-only">{{ formatFigure(value) }}</span>
    <span class="frame-figure-number gl-block gl-whitespace-nowrap gl-tabular-nums" aria-hidden="true">
      {{ counted }}
    </span>
  </p>
</template>

<style scoped>
.frame-figure {
  container-type: inline-size;
}

.frame-figure-number {
  font-size: min(clamp(60px, min(19vw, 11vh), 100px), calc(100cqi / var(--frame-figure-width)));
  font-weight: 500;
  line-height: 0.8;
  letter-spacing: -0.07em;
}

@media (min-width: 768px) {
  .frame-figure-number {
    font-size: min(clamp(84px, min(14vw, 26vh), 228px), calc(100cqi / var(--frame-figure-width)));
  }
}
</style>
