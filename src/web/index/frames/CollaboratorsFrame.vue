<script setup lang="ts">
import { computed } from 'vue';
import ContentFrame from './ContentFrame.vue';
import { collaboratorsFrameCopy } from './collaboratorsFrame';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';

const {
  uniqueCollaborators,
  progress,
  flip = false,
} = defineProps<{
  uniqueCollaborators: number;
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => collaboratorsFrameCopy(uniqueCollaborators));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #copy>
      <p class="gl-mb-5 gl-text-sm gl-text-brand-gray-02">You collaborated with</p>
      <FrameFigure :value="uniqueCollaborators" :progress="progress" />
      <p class="gl-mb-5 gl-mt-5 gl-text-brand-gray-02">{{ copy.unit }}</p>
      <p class="gl-mb-0 gl-max-w-[26ch] gl-text-600 gl-font-semibold gl-leading-28">
        Through code reviews, commits, and teamwork! 🤝
      </p>
    </template>
    <template #visualisation>
      <FrameVisualisation :value="uniqueCollaborators" :progress="progress" :label="copy.visualisationLabel" />
    </template>
  </ContentFrame>
</template>
