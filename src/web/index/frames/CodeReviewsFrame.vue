<script setup lang="ts">
import { computed } from 'vue';
import ContentFrame from './ContentFrame.vue';
import { codeReviewsFrameCopy } from './codeReviewsFrame';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';

const {
  totalReviewedMRs,
  totalComments,
  progress,
  flip = false,
} = defineProps<{
  totalReviewedMRs: number;
  totalComments: number;
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => codeReviewsFrameCopy({ totalReviewedMRs, totalComments }));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #copy>
      <p class="gl-mb-5 gl-text-lg gl-leading-24 md:gl-mb-7 md:gl-text-size-h2 md:gl-leading-28">You reviewed</p>
      <FrameFigure :value="totalReviewedMRs" :progress="progress" />
      <p
        class="gl-mb-0 gl-mt-4 gl-text-size-h2 gl-font-semibold gl-leading-28 md:gl-mt-6 md:gl-text-size-h-display md:gl-leading-36"
      >
        {{ copy.noun }}
      </p>
      <p class="gl-mb-0 gl-mt-4 gl-font-bold gl-tabular-nums md:gl-mt-6 md:gl-text-lg">{{ copy.comments }}</p>
      <p v-if="copy.cheer" class="gl-mb-0 gl-mt-2 gl-text-brand-gray-02 md:gl-text-lg">{{ copy.cheer }}</p>
    </template>
    <template #visualisation>
      <FrameVisualisation v-bind="{ value: totalReviewedMRs, progress, ariaLabel: copy.visualisationLabel }" />
    </template>
  </ContentFrame>
</template>
