<script setup lang="ts">
import { computed } from 'vue';
import { codePersonality } from '../codePersonality';
import ContentFrame from './ContentFrame.vue';
import FrameVisualisation from './FrameVisualisation.vue';
import { personalityVisualisation } from './personalityFrame';

const {
  totalAuthoredMRs,
  totalReviewedMRs,
  totalLinesAdded,
  totalLinesDeleted,
  progress,
  flip = false,
} = defineProps<{
  totalAuthoredMRs: number;
  totalReviewedMRs: number;
  totalLinesAdded: number;
  totalLinesDeleted: number;
  progress: number;
  flip?: boolean;
}>();

const figures = computed(() => ({ totalAuthoredMRs, totalReviewedMRs, totalLinesAdded, totalLinesDeleted }));
const personality = computed(() => codePersonality(figures.value));
const visualisation = computed(() => personalityVisualisation(figures.value));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #copy>
      <p class="gl-mb-5 gl-text-size-h2 gl-leading-28">Your code personality is</p>
      <p class="gl-mb-5 gl-text-[4rem] gl-leading-1 md:gl-text-[6rem]" aria-hidden="true">{{ personality.emoji }}</p>
      <h2
        class="gl-m-0 gl-wrap-break-word gl-text-size-h1-xl gl-font-bold gl-leading-1 gl-text-neutral-0 md:gl-text-[3.75rem]"
      >
        {{ personality.title }}
      </h2>
      <p class="gl-mb-0 gl-mt-5 gl-text-size-h2 gl-leading-28">{{ personality.desc }}</p>
    </template>
    <template #visualisation>
      <FrameVisualisation
        :value="visualisation.value"
        :progress="progress"
        :label="visualisation.visualisationLabel"
        :caption="visualisation.caption"
      />
    </template>
  </ContentFrame>
</template>
