<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import { readArchetype } from '../archetype';
import { stageCells } from '../stage';
import FrameCopy from './FrameCopy.vue';
import { yourMarkCopy } from './yourMarkFrame';

const props = defineProps<{
  totalAuthoredMRs: number;
  totalReviewedMRs: number;
  totalLinesAdded: number;
  totalLinesDeleted: number;
  totalMergedMRs: number;
  capabilities: Pick<RunCapabilities, 'diffStats'>;
  progress: number;
}>();

const copy = computed(() =>
  yourMarkCopy({ archetype: readArchetype(props), cells: stageCells(props.totalMergedMRs).count }),
);
</script>

<template>
  <FrameCopy :copy="copy" :progress="progress" />
</template>
