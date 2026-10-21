<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import ScrollStory from './ScrollStory.vue';
import { type StorySources, storyFigures } from './storyFigures';
import { withComponents } from './storyFrameComponents';
import { type StoryContext, storyFrames } from './storyFrames';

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

const figures = computed(() =>
  storyFigures(
    {
      authoredMergeRequests: props.authoredMergeRequests,
      reviewedMergeRequests: props.reviewedMergeRequests,
      issues: props.issues,
      epics: props.epics,
      contributions: props.contributions,
      username: props.userInfo.username,
    },
    props.gitlabYear,
  ),
);

const frames = computed(() => withComponents(storyFrames(figures.value, props)));
</script>

<template>
  <ScrollStory :frames="frames" />
</template>
