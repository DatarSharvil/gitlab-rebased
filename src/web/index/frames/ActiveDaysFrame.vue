<script setup lang="ts">
import { shareOfYear } from './activeDaysFrame';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import { plural } from './frameCopy';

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
</script>

<template>
  <ContentFrame :flip="flip">
    <template #lead>You were active on</template>
    <template #copy>
      <FrameFigure :value="activeDays" :progress="progress" />
      <p class="gl-text-600 gl-leading-28 gl-font-semibold gl-text-default gl-mt-5 gl-mb-3">
        {{ plural(activeDays, 'day') }} this year
      </p>
      <p class="gl-text-base gl-leading-20 gl-text-subtle gl-mb-0">{{ shareOfYear(activeDays, gitlabYear) }}</p>
    </template>
  </ContentFrame>
</template>
