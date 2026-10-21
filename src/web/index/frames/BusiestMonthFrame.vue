<script setup lang="ts">
import { computed } from 'vue';
import type { StoryFigures } from '../storyFigures';
import { busiestMonthCopy } from './busiestMonthFrame';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';

const {
  busiestMonth,
  progress,
  flip = false,
} = defineProps<{
  busiestMonth: StoryFigures['busiestMonth'];
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => busiestMonthCopy(busiestMonth));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #copy>
      <p class="gl-mb-3 gl-text-600 gl-font-semibold gl-leading-28">{{ copy.lead }}</p>
      <p
        v-if="copy.month"
        class="gl-mb-6 gl-text-[2.5rem] gl-font-bold gl-leading-1 gl-wrap-break-word md:gl-text-[3.75rem]"
      >
        {{ copy.month }}
      </p>
      <FrameFigure :value="busiestMonth.count" :progress="progress" />
      <p class="gl-mb-0 gl-mt-4 gl-text-brand-gray-02">{{ copy.unit }}</p>
      <p v-if="copy.cheer" class="gl-mb-0 gl-mt-6 gl-text-500-fixed gl-leading-28">{{ copy.cheer }}</p>
    </template>
    <template #visualisation>
      <FrameVisualisation :value="busiestMonth.count" :progress="progress" :aria-label="copy.visualisationLabel" />
    </template>
  </ContentFrame>
</template>
