<script setup lang="ts">
import { computed } from 'vue';
import { useReducedMotion } from '../composables/useReducedMotion';
import CountUp from '../countup/CountUp.vue';
import { formatFigure } from '../figureFormat';
import RebasedCard from './RebasedCard.vue';
import { attachesToFigure, STAT_COUNT_UP_SECONDS, STAT_DESCRIPTION, STAT_TITLE, STAT_UNIT, STAT_VALUE } from './stat';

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
</script>

<template>
  <RebasedCard variant="subtle" class="gl-text-center">
    <p v-if="title" :class="STAT_TITLE">{{ title }}</p>
    <div :class="STAT_VALUE">
      <CountUp v-if="counting" :end-val="value" :duration="STAT_COUNT_UP_SECONDS" :decimal-places="decimalPlaces" />
      <span v-else :class="{ 'gl-text-subtle': typeof value === 'string' }">{{ figure }}</span>
      <template v-if="unit">
        <span v-if="attachesToFigure(unit)">{{ unit }}</span>
        <span v-else :class="STAT_UNIT">{{ unit }}</span>
      </template>
      <span v-if="$slots.unit" :class="STAT_UNIT"><slot name="unit" /></span>
    </div>
    <div v-if="description || $slots.description" :class="STAT_DESCRIPTION">
      <slot name="description">{{ description }}</slot>
    </div>
    <slot />
  </RebasedCard>
</template>
