<script setup lang="ts">
import { computed } from 'vue';
import type { YearAt } from '../components/yearMenu';
import { readerTimeZone } from '../figures/activity';
import StoryRun from './StoryRun.vue';
import { type StorySources, storyFigures } from './storyFigures';
import type { StoryContext } from './storyLevels';
import { type StoryCapabilities, storyYear } from './storyYear';

const props = defineProps<{
  authoredMergeRequests: StorySources['authoredMergeRequests'];
  reviewedMergeRequests: StorySources['reviewedMergeRequests'];
  issues: StorySources['issues'];
  epics: StorySources['epics'];
  contributions?: StorySources['contributions'];
  awards?: StorySources['awards'];
  instanceUrl: string;
  reader: StoryContext['reader'];
  gitlabYear: string;
  capabilities: StoryCapabilities;
  base: string;
  years?: readonly YearAt[];
}>();

// Astro hands a component its page's style scope, whose `.spread` would then match the run's own.
defineOptions({ inheritAttrs: false });

const figures = computed(() => {
  const sources = { ...props, username: props.reader.username, joinedAt: props.reader.joinedAt };
  return storyFigures(storyYear(sources, props.gitlabYear, props.capabilities), readerTimeZone());
});

const context = computed<StoryContext>(() => ({
  reader: props.reader,
  gitlabYear: props.gitlabYear,
  base: props.base,
  instanceUrl: props.instanceUrl,
}));
</script>

<template>
  <StoryRun :figures="figures" :context="context" :years="years" />
</template>
