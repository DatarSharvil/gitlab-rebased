<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import ContentFrame from './ContentFrame.vue';
import FrameVisualisation from './FrameVisualisation.vue';
import { personalityBlocks, framePersonality } from './personalityFrame';

const {
  totalAuthoredMRs,
  totalReviewedMRs,
  totalLinesAdded,
  totalLinesDeleted,
  capabilities,
  progress,
  flip = false,
} = defineProps<{
  totalAuthoredMRs: number;
  totalReviewedMRs: number;
  totalLinesAdded: number;
  totalLinesDeleted: number;
  capabilities: Pick<RunCapabilities, 'diffStats'>;
  progress: number;
  flip?: boolean;
}>();

const figures = computed(() => ({ totalAuthoredMRs, totalReviewedMRs, totalLinesAdded, totalLinesDeleted }));
const personality = computed(() => framePersonality(figures.value, capabilities));
const blocks = computed(() => personalityBlocks({ totalAuthoredMRs, totalReviewedMRs, capabilities }));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #lead>Your code personality is</template>
    <template #copy>
      <CapabilityNotice v-if="!personality" capability="diffStats" layout="stacked" />
      <template v-else>
        <p class="gl-mb-5 gl-text-[4rem] gl-leading-1 md:gl-text-[6rem]" aria-hidden="true">{{ personality.emoji }}</p>
        <h2
          class="gl-m-0 gl-wrap-break-word gl-text-size-h1-xl gl-font-bold gl-leading-1 gl-text-default md:gl-text-[3.75rem]"
        >
          {{ personality.title }}
        </h2>
        <p class="gl-mb-0 gl-mt-5 gl-text-size-h2 gl-leading-28">{{ personality.desc }}</p>
      </template>
    </template>
    <template #visualisation>
      <FrameVisualisation v-bind="blocks" :progress="progress" />
    </template>
  </ContentFrame>
</template>
