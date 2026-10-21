<script setup lang="ts">
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import { counted, plural } from './frameCopy';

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
</script>

<template>
  <ContentFrame :flip="flip">
    <template #lead>Beyond code, you managed</template>
    <template #copy>
      <FrameFigure :value="totalIssues" :progress="progress" />
      <p class="gl-text-600 gl-leading-28 gl-font-semibold gl-mt-5 gl-mb-0">{{ plural(totalIssues, 'issue') }}</p>
      <p v-if="capabilities.epics" class="gl-text-600 gl-leading-28 gl-font-semibold gl-mb-0">
        and {{ counted(totalEpics, 'epic') }}
      </p>
      <CapabilityNotice v-else class="gl-mt-3" capability="epics" layout="stacked" />
      <p class="gl-hidden gl-text-subtle gl-mt-5 gl-mb-0 md:gl-block">Planning and tracking the big picture! 🎯</p>
    </template>
  </ContentFrame>
</template>
