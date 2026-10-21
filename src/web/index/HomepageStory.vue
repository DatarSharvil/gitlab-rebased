<script setup lang="ts">
import { type Component, computed, markRaw } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import ActiveDaysFrame from './frames/ActiveDaysFrame.vue';
import BusiestMonthFrame from './frames/BusiestMonthFrame.vue';
import ClosingFrame from './frames/ClosingFrame.vue';
import CodeReviewsFrame from './frames/CodeReviewsFrame.vue';
import CollaboratorsFrame from './frames/CollaboratorsFrame.vue';
import CoverFrame from './frames/CoverFrame.vue';
import CycleTimeFrame from './frames/CycleTimeFrame.vue';
import IssuesEpicsFrame from './frames/IssuesEpicsFrame.vue';
import LanguagesFrame from './frames/LanguagesFrame.vue';
import LinesOfCodeFrame from './frames/LinesOfCodeFrame.vue';
import PersonalityFrame from './frames/PersonalityFrame.vue';
import TopProjectFrame from './frames/TopProjectFrame.vue';
import TotalMergeRequestsFrame from './frames/TotalMergeRequestsFrame.vue';
import ScrollStory from './ScrollStory.vue';
import { type StorySources, storyFigures } from './storyFigures';
import { type FrameComponent, type StoryContext, storyFrames } from './storyFrames';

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

const COMPONENTS = {
  CoverFrame,
  TotalMergeRequestsFrame,
  LinesOfCodeFrame,
  ActiveDaysFrame,
  BusiestMonthFrame,
  CollaboratorsFrame,
  TopProjectFrame,
  LanguagesFrame,
  CodeReviewsFrame,
  IssuesEpicsFrame,
  CycleTimeFrame,
  PersonalityFrame,
  ClosingFrame,
} satisfies Record<FrameComponent, Component>;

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

const frames = computed(() =>
  storyFrames(figures.value, props).map((frame) => ({ ...frame, component: markRaw(COMPONENTS[frame.component]) })),
);
</script>

<template>
  <ScrollStory :frames="frames" />
</template>
