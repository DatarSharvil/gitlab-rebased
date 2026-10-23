<script setup lang="ts">
import { computed } from 'vue';
import { archetype } from '../archetype';
import { stageCells } from '../stage';
import FrameCopy from './FrameCopy.vue';
import { yourMarkCopy } from './yourMarkFrame';

const props = defineProps<{
  totalAuthoredMRs: number;
  totalReviewedMRs: number;
  totalLinesAdded: number | null;
  totalLinesDeleted: number | null;
  totalMergedMRs: number;
  progress: number;
}>();

const copy = computed(() =>
  yourMarkCopy({ archetype: archetype(props), cells: stageCells(props.totalMergedMRs).count }),
);
</script>

<template>
  <FrameCopy :copy="copy" :progress="progress" />
</template>
