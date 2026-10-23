<script setup lang="ts">
import type { StoryFrame } from '../storyFrames';
import CoverFrame from './CoverFrame.vue';
import FinaleFrame from './FinaleFrame.vue';
import FrameCopy from './FrameCopy.vue';
import TogetherFrame from './TogetherFrame.vue';
import YourCardFrame from './YourCardFrame.vue';

const { frame, progress } = defineProps<{ frame: StoryFrame; progress: number }>();

const emit = defineEmits<{ begin: [keyboard: boolean] }>();
</script>

<template>
  <CoverFrame v-if="frame.kind === 'cover'" v-bind="frame.props" :progress="progress" @begin="emit('begin', $event)" />
  <TogetherFrame v-else-if="frame.kind === 'together'" v-bind="frame.props" :progress="progress" />
  <FinaleFrame v-else-if="frame.kind === 'finale'" :progress="progress" />
  <YourCardFrame v-else-if="frame.kind === 'your-card'" v-bind="frame.props" :progress="progress" />
  <FrameCopy v-else :copy="frame.copy(progress)" :side="frame.stage.side" :progress="progress" />
</template>
