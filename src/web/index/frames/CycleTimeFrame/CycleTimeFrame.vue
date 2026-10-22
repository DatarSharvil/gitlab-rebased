<script setup lang="ts">
import ContentFrame from '../ContentFrame/ContentFrame.vue';
import FrameFigure from '../FrameFigure/FrameFigure.vue';
import { counted, plural } from '../frameCopy';

const { averageMRCycleTime, totalMergedMRs, progress } = defineProps<{
  averageMRCycleTime: number;
  totalMergedMRs: number;
  progress: number;
}>();
</script>

<template>
  <ContentFrame>
    <template #lead>Your average MR cycle time</template>
    <template #copy>
      <FrameFigure :value="averageMRCycleTime" :progress="progress" />
      <p class="gl-mb-3 gl-mt-4 gl-text-subtle md:gl-mb-6 md:gl-mt-6">{{ plural(averageMRCycleTime, 'hour') }}</p>
      <p class="gl-mb-3 gl-text-600 gl-font-semibold md:gl-mb-5">From opening to merging ⚡</p>
      <p class="gl-mb-0 gl-text-sm gl-text-subtle">
        {{ totalMergedMRs ? `Based on ${counted(totalMergedMRs, 'merged MR')}` : 'No merged MRs to average yet' }}
      </p>
    </template>
  </ContentFrame>
</template>
