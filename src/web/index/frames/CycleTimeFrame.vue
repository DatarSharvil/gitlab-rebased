<script setup lang="ts">
import { computed } from 'vue';
import ContentFrame from './ContentFrame.vue';
import { cycleTimeBlocks, cycleTimeFrameCopy } from './cycleTimeFrame';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';

const {
  averageMRCycleTime,
  totalMergedMRs,
  progress,
  flip = false,
} = defineProps<{
  averageMRCycleTime: number;
  totalMergedMRs: number;
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => cycleTimeFrameCopy(averageMRCycleTime, totalMergedMRs));
const blocks = computed(() => cycleTimeBlocks({ averageMRCycleTime }));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #lead>Your average MR cycle time</template>
    <template #copy>
      <FrameFigure :value="averageMRCycleTime" :progress="progress" />
      <p class="gl-mb-3 gl-mt-4 gl-text-subtle md:gl-mb-6 md:gl-mt-6">{{ copy.unit }}</p>
      <p class="gl-mb-3 gl-text-600 gl-font-semibold md:gl-mb-5">From opening to merging ⚡</p>
      <p class="gl-mb-0 gl-text-sm gl-text-subtle">{{ copy.basis }}</p>
    </template>
    <template #visualisation>
      <FrameVisualisation v-bind="blocks" :progress="progress" />
    </template>
  </ContentFrame>
</template>
