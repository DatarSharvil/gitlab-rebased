<script setup lang="ts">
import { computed } from 'vue';
import { useReducedMotion } from '../composables/useReducedMotion';
import CountUp from '../countup/CountUp.vue';
import { formatFigure } from '../figureFormat';
import RebasedCard from './RebasedCard.vue';
import { attachesToFigure } from './stat';

const {
  title = undefined,
  value,
  unit = undefined,
  description = undefined,
  countUp = false,
  decimalPlaces = 0,
} = defineProps<{
  title?: string;
  value: number | string;
  unit?: string;
  description?: string;
  countUp?: boolean;
  decimalPlaces?: number;
}>();

const reducedMotion = useReducedMotion();

const counting = computed(() => countUp && typeof value === 'number' && !reducedMotion.value);

const figure = computed(() => (typeof value === 'number' ? formatFigure(value, { decimalPlaces }) : value));

const UNIT = 'gl-ml-2 gl-text-base gl-leading-20 gl-font-normal gl-text-subtle';
</script>

<template>
  <RebasedCard variant="subtle">
    <p v-if="title" class="tile-label gl-mb-4 gl-text-subtle">{{ title }}</p>
    <div class="tile-figure gl-flex gl-flex-wrap gl-items-baseline gl-text-strong">
      <CountUp v-if="counting" :end-val="value" :duration="2" :decimal-places="decimalPlaces" />
      <span v-else :class="{ 'gl-text-subtle': typeof value === 'string' }">{{ figure }}</span>
      <template v-if="unit">
        <span v-if="attachesToFigure(unit)">{{ unit }}</span>
        <span v-else :class="UNIT">{{ unit }}</span>
      </template>
      <span v-if="$slots.unit" :class="UNIT"><slot name="unit" /></span>
    </div>
    <div v-if="description || $slots.description" class="gl-mt-3 gl-text-sm gl-text-subtle">
      <slot name="description">{{ description }}</slot>
    </div>
    <slot />
  </RebasedCard>
</template>
