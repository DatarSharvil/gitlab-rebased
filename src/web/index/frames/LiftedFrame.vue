<script setup lang="ts">
import { computed } from 'vue';
import FrameCopy from './FrameCopy.vue';
import { liftedFrameCopy } from './liftedFrame';

const { totalReviewedMRs, progress } = defineProps<{
  totalReviewedMRs: number;
  progress: number;
}>();

const copy = computed(() => liftedFrameCopy(totalReviewedMRs));
</script>

<template>
  <FrameCopy :copy="copy" :progress="progress" />
</template>
