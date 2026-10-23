<script setup lang="ts">
import { computed } from 'vue';
import type { StoryFigures } from '../storyFigures';
import FrameCopy from './FrameCopy.vue';
import { multiplyCopy, rolledCount } from './multiplyFrame';

const { totalMergedMRs, longestOpen, progress } = defineProps<{
  totalMergedMRs: number;
  longestOpen: StoryFigures['longestOpen'];
  progress: number;
}>();

const copy = computed(() => multiplyCopy({ totalMergedMRs, longestOpen }, rolledCount(progress, totalMergedMRs)));
</script>

<template>
  <FrameCopy :copy="copy" :progress="progress" side="left" />
</template>
