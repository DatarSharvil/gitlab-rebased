<script setup lang="ts">
import { computed } from 'vue';
import type { StoryFigures } from '../storyFigures';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';
import { topProjectFrameCopy } from './topProjectFrame';

const {
  mostActiveProject,
  progress,
  flip = false,
} = defineProps<{
  mostActiveProject: StoryFigures['mostActiveProject'];
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => topProjectFrameCopy(mostActiveProject));

// Bound as an object: vue-tsc reads a hyphenated `aria-label` as the attribute, not the `ariaLabel` prop.
const visualisation = computed(() => ({
  value: mostActiveProject[1],
  progress,
  ariaLabel: copy.value.ariaLabel,
}));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #copy>
      <p class="gl-mb-2 gl-text-size-h2 gl-leading-28 gl-text-neutral-0 md:gl-mb-3">Your #1 project was</p>
      <p
        class="gl-mb-4 gl-text-size-h2 gl-font-bold gl-leading-24 gl-text-neutral-0 gl-wrap-break-word sm:gl-text-size-h2-xl sm:gl-leading-28 md:gl-mb-6 md:gl-text-[3rem] md:gl-leading-1"
      >
        {{ mostActiveProject[0] }}
      </p>
      <FrameFigure :value="mostActiveProject[1]" :progress="progress" />
      <p class="gl-mb-0 gl-mt-3 gl-text-size-h2 gl-leading-28 gl-text-neutral-0">{{ copy.noun }}</p>
    </template>
    <template #visualisation>
      <FrameVisualisation v-bind="visualisation" />
    </template>
  </ContentFrame>
</template>
