<script setup lang="ts">
import { computed } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import { shownProgress } from './frameProgress';
import { GRID_CELLS, litCells } from './frameVisualisation';

const {
  value,
  progress,
  caption = '',
} = defineProps<{
  value: number;
  progress: number;
  ariaLabel: string;
  caption?: string;
}>();

const reducedMotion = useReducedMotion();

const lit = computed(() => litCells(value, shownProgress(progress, reducedMotion.value)));
</script>

<template>
  <div class="gl-relative gl-size-full">
    <div
      role="img"
      :aria-label="ariaLabel"
      class="gl-grid gl-size-full gl-grid-cols-10 gl-grid-rows-10 gl-gap-2 md:gl-gap-3"
    >
      <span
        v-for="cell in GRID_CELLS"
        :key="cell"
        :class="cell <= lit ? 'gl-bg-brand-orange-02p' : 'gl-bg-alpha-light-8'"
      />
    </div>
    <p
      v-if="caption"
      class="gl-absolute gl-inset-x-0 gl-top-full gl-mb-0 gl-mt-4 gl-text-center gl-text-sm gl-text-brand-gray-02"
    >
      {{ caption }}
    </p>
  </div>
</template>
