<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../../components/CapabilityNotice/CapabilityNotice.vue';
import { codePersonality } from '../../codePersonality';
import ContentFrame from '../ContentFrame/ContentFrame.vue';
import { FRAME_DISPLAY } from '../frameClasses';

const { totalAuthoredMRs, totalReviewedMRs, totalLinesAdded, totalLinesDeleted, capabilities } = defineProps<{
  totalAuthoredMRs: number;
  totalReviewedMRs: number;
  totalLinesAdded: number;
  totalLinesDeleted: number;
  capabilities: Pick<RunCapabilities, 'diffStats'>;
  progress: number;
}>();

const personality = computed(() =>
  capabilities.diffStats
    ? codePersonality({ totalAuthoredMRs, totalReviewedMRs, totalLinesAdded, totalLinesDeleted })
    : null,
);
</script>

<template>
  <ContentFrame>
    <template #lead>Your code personality is</template>
    <template #copy>
      <CapabilityNotice v-if="!personality" capability="diffStats" layout="stacked" />
      <template v-else>
        <p :class="['gl-mb-5', FRAME_DISPLAY]" aria-hidden="true">{{ personality.emoji }}</p>
        <h2 :class="['gl-m-0 gl-wrap-break-word', FRAME_DISPLAY]">
          {{ personality.title }}
        </h2>
        <p class="gl-mb-0 gl-mt-5 gl-text-size-h2 gl-leading-28">{{ personality.desc }}</p>
      </template>
    </template>
  </ContentFrame>
</template>
