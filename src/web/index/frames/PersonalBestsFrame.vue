<script setup lang="ts">
import { computed } from 'vue';
import type { StoryFigures } from '../storyFigures';
import FrameCopy from './FrameCopy.vue';
import { personalBestsFrameCopy } from './personalBestsFrame';

const props = defineProps<{
  fastestMergeHours: StoryFigures['fastestMergeHours'];
  medianMergeHours: StoryFigures['medianMergeHours'];
  longestStreak: StoryFigures['longestStreak'];
  medianStreakDays: StoryFigures['medianStreakDays'];
  longestOpen: StoryFigures['longestOpen'];
  medianOpenDays: StoryFigures['medianOpenDays'];
  progress: number;
}>();

const copy = computed(() => personalBestsFrameCopy(props));
</script>

<template>
  <FrameCopy :copy="copy" :progress="props.progress" side="left" />
</template>
