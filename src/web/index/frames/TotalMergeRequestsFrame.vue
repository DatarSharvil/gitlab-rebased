<script setup lang="ts">
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import { plural } from './frameCopy';
import { formatFigure } from './frameFigure';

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
</script>

<template>
  <ContentFrame :flip="flip">
    <template #lead>This year you shipped</template>
    <template #copy>
      <FrameFigure :value="totalAuthoredMRs" :progress="progress" />
      <p
        class="gl-mb-0 gl-mt-4 gl-text-size-h2 gl-font-semibold gl-leading-28 md:gl-mt-6 md:gl-text-size-h-display md:gl-leading-36"
      >
        {{ plural(totalAuthoredMRs, 'merge request') }}
      </p>
      <ul
        class="gl-mb-0 gl-mt-4 gl-flex gl-list-none gl-flex-wrap gl-gap-x-6 gl-gap-y-2 gl-p-0 gl-text-subtle md:gl-mt-6 md:gl-text-lg"
      >
        <li>
          <span class="gl-font-bold gl-tabular-nums gl-text-default">{{ formatFigure(totalReviewedMRs) }}</span>
          {{ plural(totalReviewedMRs, 'review given', 'reviews given') }}
        </li>
        <li>
          <span class="gl-font-bold gl-tabular-nums gl-text-default">{{ formatFigure(uniqueProjects) }}</span>
          {{ plural(uniqueProjects, 'project') }}
        </li>
      </ul>
    </template>
  </ContentFrame>
</template>
