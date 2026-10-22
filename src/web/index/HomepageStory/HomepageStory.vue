<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import ScrollStory from '../ScrollStory/ScrollStory.vue';
import { type StorySources, storyFigures } from '../storyFigures';
import { type StoryContext, storyFrames } from '../storyFrames';

const props = defineProps<{
  authoredMergeRequests: StorySources['authoredMergeRequests'];
  reviewedMergeRequests: StorySources['reviewedMergeRequests'];
  issues: StorySources['issues'];
  epics: StorySources['epics'];
  contributions?: StorySources['contributions'];
  userInfo: StoryContext['userInfo'];
  gitlabYear: string;
  capabilities: RunCapabilities;
  base: string;
}>();

const frames = computed(() =>
  storyFrames(storyFigures({ ...props, username: props.userInfo.username }, props.gitlabYear), props),
);
</script>

<template>
  <ScrollStory :frames="frames" />
</template>
