<script setup lang="ts">
import { computed } from 'vue';
import { type ProgressBarVariant, progressShare } from './progressBar';

const props = withDefaults(
  defineProps<{ value: number; max?: number; variant?: ProgressBarVariant; label: string }>(),
  {
    max: 100,
    variant: 'success',
  },
);

const share = computed(() => progressShare(props.value, props.max));

const FILLS = {
  success: 'bg-(--gl-status-success-icon-color)',
  danger: 'bg-(--gl-status-danger-icon-color)',
  warning: 'bg-(--gl-status-warning-icon-color)',
  info: 'bg-(--gl-status-info-icon-color)',
  neutral: 'bg-(--gl-status-neutral-icon-color)',
  brand: 'bg-(--gl-status-brand-icon-color)',
} as const;
</script>

<template>
  <div
    role="progressbar"
    :aria-label="label"
    aria-valuemin="0"
    :aria-valuemax="max"
    :aria-valuenow="value"
    class="gl-h-3 gl-rounded-full gl-bg-strong gl-overflow-hidden"
  >
    <div
      class="gl-h-full gl-rounded-full gl-transition-all gl-duration-slow"
      :class="FILLS[variant]"
      :style="{ width: `${share}%` }"
    ></div>
  </div>
</template>
