<script setup lang="ts">
import { eyebrowOf, type StoryFrame } from '../storyFrames';
import CoverFrame from './CoverFrame.vue';
import FrameCopy from './FrameCopy.vue';
import YourCardFrame from './YourCardFrame.vue';

const { frame, progress } = defineProps<{ frame: StoryFrame; progress: number }>();

const emit = defineEmits<{ begin: [keyboard: boolean]; replay: [keyboard: boolean] }>();
</script>

<template>
  <CoverFrame v-if="frame.kind === 'cover'" v-bind="frame.props" :progress="progress" @begin="emit('begin', $event)" />
  <YourCardFrame
    v-else-if="frame.kind === 'your-card'"
    v-bind="frame.props"
    :progress="progress"
    @replay="emit('replay', $event)"
  />
  <FrameCopy v-else :copy="frame.copy" :side="frame.stage.side" :eyebrow="eyebrowOf(frame)" :progress="progress" />
</template>
