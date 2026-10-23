<script setup lang="ts">
import { computed } from 'vue';
import type { StoryFigures } from '../storyFigures';
import FrameCopy from './FrameCopy.vue';
import { rhythmCopy } from './rhythmFrame';

const { monthlyMerges, mergesPerWeek, longestStreak, progress } = defineProps<{
  monthlyMerges: StoryFigures['monthlyMerges'];
  mergesPerWeek: StoryFigures['mergesPerWeek'];
  longestStreak: StoryFigures['longestStreak'];
  progress: number;
}>();

const copy = computed(() => rhythmCopy({ monthlyMerges, mergesPerWeek, longestStreak }));
</script>

<template>
  <FrameCopy :copy="copy" :progress="progress" />
</template>
