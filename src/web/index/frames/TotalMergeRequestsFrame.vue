<script setup lang="ts">
import { computed } from 'vue';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';
import { totalMergeRequestsCopy } from './totalMergeRequestsFrame';

const {
  totalAuthoredMRs,
  totalReviewedMRs,
  uniqueProjects,
  progress,
  flip = false,
} = defineProps<{
  totalAuthoredMRs: number;
  totalReviewedMRs: number;
  uniqueProjects: number;
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => totalMergeRequestsCopy({ totalAuthoredMRs, totalReviewedMRs, uniqueProjects }));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #copy>
      <p class="gl-mb-5 gl-text-lg gl-leading-24 md:gl-mb-7 md:gl-text-size-h2 md:gl-leading-28">
        This year you shipped
      </p>
      <FrameFigure :value="totalAuthoredMRs" :progress="progress" />
      <p
        class="gl-mb-0 gl-mt-4 gl-text-size-h2 gl-font-semibold gl-leading-28 md:gl-mt-6 md:gl-text-size-h-display md:gl-leading-36"
      >
        {{ copy.unit }}
      </p>
      <ul
        class="gl-mb-0 gl-mt-4 gl-flex gl-list-none gl-flex-wrap gl-gap-x-6 gl-gap-y-2 gl-p-0 gl-text-brand-gray-02 md:gl-mt-6 md:gl-text-lg"
      >
        <li v-for="detail in copy.details" :key="detail.label">
          <span class="gl-font-bold gl-tabular-nums gl-text-neutral-0">{{ detail.figure }}</span> {{ detail.label }}
        </li>
      </ul>
    </template>
    <template #visualisation>
      <FrameVisualisation v-bind="{ value: totalAuthoredMRs, progress, ariaLabel: copy.visualisationLabel }" />
    </template>
  </ContentFrame>
</template>
