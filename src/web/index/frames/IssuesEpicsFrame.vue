<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';
import { issuesEpicsFrameCopy } from './issuesEpicsFrame';

const {
  totalIssues,
  totalEpics,
  capabilities,
  progress,
  flip = false,
} = defineProps<{
  totalIssues: number;
  totalEpics: number;
  capabilities: Pick<RunCapabilities, 'epics'>;
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => issuesEpicsFrameCopy({ totalIssues, totalEpics, epics: capabilities.epics }));

// `aria-label` in a template is typed as the attribute, not FrameVisualisation's required `ariaLabel` prop.
const visualisation = computed(() => ({
  value: totalIssues,
  progress,
  ariaLabel: copy.value.visualisation,
  caption: 'Each lit cell is a share of a million',
}));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #copy>
      <p class="gl-text-brand-gray-02 gl-mb-5">Beyond code, you managed</p>
      <FrameFigure :value="totalIssues" :progress="progress" />
      <p class="gl-text-600 gl-leading-28 gl-font-semibold gl-mt-5 gl-mb-0">{{ copy.issues }}</p>
      <p v-if="copy.epics" class="gl-text-600 gl-leading-28 gl-font-semibold gl-mb-0">{{ copy.epics }}</p>
      <p v-else class="gl-mt-3 gl-mb-0 gl-text-base gl-leading-20">
        Epics: <CapabilityNotice capability="epics" layout="inline" tone="inverse" />
      </p>
      <p class="gl-hidden gl-text-brand-gray-02 gl-mt-5 gl-mb-0 md:gl-block">
        Planning and tracking the big picture! 🎯
      </p>
    </template>
    <template #visualisation>
      <FrameVisualisation v-bind="visualisation" />
    </template>
  </ContentFrame>
</template>
