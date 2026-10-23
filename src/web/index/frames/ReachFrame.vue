<script setup lang="ts">
import { computed } from 'vue';
import type { ProjectMerges } from '../storyFigures';
import FrameCopy from './FrameCopy.vue';
import { reachFrameCopy } from './reachFrame';

const { projectMerges, progress } = defineProps<{
  projectMerges: readonly ProjectMerges[];
  progress: number;
}>();

const copy = computed(() => reachFrameCopy(projectMerges));
</script>

<template>
  <FrameCopy :copy="copy" :progress="progress" side="left" />
</template>
