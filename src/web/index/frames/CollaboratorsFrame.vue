<script setup lang="ts">
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import { plural } from './frameCopy';

const {
  uniqueCollaborators,
  progress,
  flip = false,
} = defineProps<{
  uniqueCollaborators: number;
  progress: number;
  flip?: boolean;
}>();
</script>

<template>
  <ContentFrame :flip="flip">
    <template #lead>You collaborated with</template>
    <template #copy>
      <FrameFigure :value="uniqueCollaborators" :progress="progress" />
      <p class="gl-mb-5 gl-mt-5 gl-text-subtle">amazing {{ plural(uniqueCollaborators, 'developer') }}</p>
      <p v-if="uniqueCollaborators > 0" class="gl-mb-0 gl-max-w-[26ch] gl-text-600 gl-font-semibold gl-leading-28">
        Through code reviews, commits, and teamwork! 🤝
      </p>
    </template>
  </ContentFrame>
</template>
