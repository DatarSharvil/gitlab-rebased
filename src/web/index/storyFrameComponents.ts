import { type Component, markRaw } from 'vue';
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
import type { StoryFrame } from './scrollStory';
import type { FrameComponent } from './storyFrames';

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

export const withComponents = (frames: readonly StoryFrame<FrameComponent>[]): StoryFrame[] =>
  frames.map((frame) => ({ ...frame, component: markRaw(COMPONENTS[frame.component]) }));
