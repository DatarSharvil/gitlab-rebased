<script setup lang="ts">
import { computed } from 'vue';
import ScrollStory from './ScrollStory.vue';
import { type StorySources, storyFigures } from './storyFigures';
import { type StoryContext, storyFrames } from './storyFrames';
import { type StoryCapabilities, storyYear } from './storyYear';

const props = defineProps<{
  authoredMergeRequests: StorySources['authoredMergeRequests'];
  reviewedMergeRequests: StorySources['reviewedMergeRequests'];
  issues: StorySources['issues'];
  epics: StorySources['epics'];
  contributions?: StorySources['contributions'];
  reader: StoryContext['reader'];
  gitlabYear: string;
  capabilities: StoryCapabilities;
  base: string;
}>();

const frames = computed(() => {
  const sources = { ...props, username: props.reader.username, joinedAt: props.reader.joinedAt };
  return storyFrames(storyFigures(storyYear(sources, props.gitlabYear, props.capabilities)), {
    reader: props.reader,
    gitlabYear: props.gitlabYear,
    base: props.base,
  });
});
</script>

<template>
  <ScrollStory :frames="frames" />
</template>
