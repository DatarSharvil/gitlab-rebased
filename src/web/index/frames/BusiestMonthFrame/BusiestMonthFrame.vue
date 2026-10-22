<script setup lang="ts">
import { computed } from 'vue';
import type { StoryFigures } from '../../storyFigures';
import ContentFrame from '../ContentFrame/ContentFrame.vue';
import FrameFigure from '../FrameFigure/FrameFigure.vue';
import { FRAME_DISPLAY } from '../frameClasses';
import { plural } from '../frameCopy';
import { busiestMonthCopy } from './busiestMonthFrame';

const { busiestMonth, progress } = defineProps<{
  busiestMonth: StoryFigures['busiestMonth'];
  progress: number;
}>();

const copy = computed(() => busiestMonthCopy(busiestMonth.month));
</script>

<template>
  <ContentFrame>
    <template #lead>{{ copy.lead }}</template>
    <template #copy>
      <p v-if="copy.month" :class="['gl-mb-6 gl-wrap-break-word', FRAME_DISPLAY]">
        {{ copy.month }}
      </p>
      <FrameFigure :value="busiestMonth.count" :progress="progress" />
      <p class="gl-mb-0 gl-mt-4 gl-text-subtle">
        {{ plural(busiestMonth.count, 'merge request shipped', 'merge requests shipped') }}
      </p>
      <p v-if="copy.cheer" class="gl-mb-0 gl-mt-6 gl-text-500-fixed gl-leading-28">{{ copy.cheer }}</p>
    </template>
  </ContentFrame>
</template>
