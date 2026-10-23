<script setup lang="ts">
import { computed } from 'vue';
import type { StoryFigures } from '../storyFigures';
import { blankPageCopy } from './blankPageFrame';
import FrameCopy from './FrameCopy.vue';

const { firstMergedOn, progress } = defineProps<{
  firstMergedOn: StoryFigures['firstMergedOn'];
  progress: number;
}>();

const copy = computed(() => blankPageCopy(firstMergedOn));
</script>

<template>
  <FrameCopy :copy="copy" :progress="progress" />
</template>
