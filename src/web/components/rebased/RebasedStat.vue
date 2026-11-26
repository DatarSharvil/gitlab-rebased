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
  <RebasedCard variant="subtle" class="gl-text-center">
    <p v-if="title" class="gl-mb-3 gl-text-base gl-leading-20 gl-text-subtle">{{ title }}</p>
    <div
      class="gl-flex gl-justify-center gl-items-baseline gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong"
    >
      <CountUp v-if="counting" :end-val="value" :duration="2" :decimal-places="decimalPlaces" />
      <span v-else :class="{ 'gl-text-subtle': typeof value === 'string' }">{{ figure }}</span>
      <template v-if="unit">
        <span v-if="attachesToFigure(unit)">{{ unit }}</span>
        <span v-else :class="UNIT">{{ unit }}</span>
      </template>
      <span v-if="$slots.unit" :class="UNIT"><slot name="unit" /></span>
    </div>
    <div v-if="description || $slots.description" class="gl-text-base gl-leading-20 gl-text-subtle">
      <slot name="description">{{ description }}</slot>
    </div>
    <slot />
  </RebasedCard>
</template>
