<script setup lang="ts">
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import { counted, plural } from './frameCopy';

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
</script>

<template>
  <ContentFrame :flip="flip">
    <template #lead>You reviewed</template>
    <template #copy>
      <FrameFigure :value="totalReviewedMRs" :progress="progress" />
      <p
        class="gl-mb-0 gl-mt-4 gl-text-size-h2 gl-font-semibold gl-leading-28 md:gl-mt-6 md:gl-text-size-h-display md:gl-leading-36"
      >
        {{ plural(totalReviewedMRs, 'merge request') }}
      </p>
      <p class="gl-mb-0 gl-mt-4 gl-font-bold gl-tabular-nums md:gl-mt-6 md:gl-text-lg">
        {{ counted(totalComments, 'comment') }} left
      </p>
      <p v-if="totalReviewedMRs > 0" class="gl-mb-0 gl-mt-2 gl-text-subtle md:gl-text-lg">
        Helping teammates ship better code!&nbsp;💪
      </p>
    </template>
  </ContentFrame>
</template>
