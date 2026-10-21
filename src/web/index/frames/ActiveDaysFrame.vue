<script setup lang="ts">
import { computed } from 'vue';
import { activeDaysFrameCopy } from './activeDaysFrame';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';

const {
  activeDays,
  activeDaysPercent,
  progress,
  flip = false,
} = defineProps<{
  activeDays: number;
  activeDaysPercent: number;
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => activeDaysFrameCopy(activeDays, activeDaysPercent));

// Bound as an object: `aria-label` in the template reads as the native attribute to vue-tsc, `:ariaLabel` fails lint.
const visualisation = computed(() => ({ value: activeDays, progress, ariaLabel: copy.value.visualisationLabel }));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #copy>
      <p class="gl-text-600 gl-leading-28 gl-text-neutral-0 gl-mb-5">You were active on</p>
      <FrameFigure :value="activeDays" :progress="progress" />
      <p class="gl-text-600 gl-leading-28 gl-font-semibold gl-text-neutral-0 gl-mt-5 gl-mb-3">{{ copy.unit }}</p>
      <p class="gl-text-base gl-leading-20 gl-text-brand-gray-02 gl-mb-0">{{ copy.share }}</p>
    </template>
    <template #visualisation>
      <FrameVisualisation v-bind="visualisation" />
    </template>
  </ContentFrame>
</template>
