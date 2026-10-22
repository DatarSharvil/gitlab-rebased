<script setup lang="ts">
import ContentFrame from '../ContentFrame/ContentFrame.vue';
import FrameFigure from '../FrameFigure/FrameFigure.vue';
import { plural } from '../frameCopy';
import { shareOfYear } from './activeDaysFrame';

const { activeDays, gitlabYear, progress } = defineProps<{
  activeDays: number;
  gitlabYear: string;
  progress: number;
}>();
</script>

<template>
  <ContentFrame>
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
