<script setup lang="ts">
import { computed } from 'vue';
import { PROGRESS_BAR_TRACK, type ProgressBarVariant, progressBarFillClasses, progressShare } from './progressBar';

const props = withDefaults(
  defineProps<{ value: number; max?: number; variant?: ProgressBarVariant; label: string }>(),
  {
    max: 100,
    variant: 'success',
  },
);

const share = computed(() => progressShare(props.value, props.max));
</script>

<template>
  <div
    role="progressbar"
    :aria-label="label"
    aria-valuemin="0"
    :aria-valuemax="max"
    :aria-valuenow="value"
    :class="PROGRESS_BAR_TRACK"
  >
    <div :class="progressBarFillClasses(variant)" :style="{ width: `${share}%` }"></div>
  </div>
</template>
