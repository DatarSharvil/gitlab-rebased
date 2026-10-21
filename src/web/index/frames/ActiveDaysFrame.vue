<script setup lang="ts">
import { computed } from 'vue';
import { activeDaysFrameCopy } from './activeDaysFrame';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';

const {
  activeDays,
  gitlabYear,
  progress,
  flip = false,
} = defineProps<{
  activeDays: number;
  gitlabYear: string;
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => activeDaysFrameCopy(activeDays, gitlabYear));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #lead>You were active on</template>
    <template #copy>
      <FrameFigure :value="activeDays" :progress="progress" />
      <p class="gl-text-600 gl-leading-28 gl-font-semibold gl-text-neutral-0 gl-mt-5 gl-mb-3">{{ copy.unit }}</p>
      <p class="gl-text-base gl-leading-20 gl-text-brand-gray-02 gl-mb-0">{{ copy.share }}</p>
    </template>
    <template #visualisation>
      <FrameVisualisation :value="activeDays" :progress="progress" :label="copy.visualisationLabel" />
    </template>
  </ContentFrame>
</template>
