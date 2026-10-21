<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';
import { withheldGridLabel } from './frameCopy';
import { linesOfCodeCopy } from './linesOfCodeFrame';

const {
  totalLinesAdded,
  totalLinesDeleted,
  capabilities,
  progress,
  flip = false,
} = defineProps<{
  totalLinesAdded: number;
  totalLinesDeleted: number;
  capabilities: Pick<RunCapabilities, 'diffStats'>;
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => linesOfCodeCopy(totalLinesAdded, totalLinesDeleted));

const visualisation = computed(() =>
  capabilities.diffStats
    ? { value: totalLinesAdded, visualisationLabel: copy.value.visualisationLabel }
    : { value: 0, visualisationLabel: withheldGridLabel('diffStats') },
);
</script>

<template>
  <ContentFrame :flip="flip">
    <template #copy>
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" tone="inverse" />
      <template v-else>
        <p class="gl-text-size-h2 gl-leading-28 gl-text-neutral-0 gl-mb-3 md:gl-mb-5">Your fingers typed</p>
        <FrameFigure :value="totalLinesAdded" :progress="progress" />
        <p
          class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-neutral-0 gl-mt-3 gl-mb-0 md:gl-text-size-h-display md:gl-leading-36 md:gl-mt-4"
        >
          {{ copy.added }}
        </p>
        <p
          class="gl-text-base gl-leading-20 gl-text-brand-pink-01g gl-mt-4 gl-mb-0 md:gl-text-size-h2 md:gl-leading-28 md:gl-mt-5"
        >
          {{ copy.deleted }}
        </p>
        <p
          class="gl-text-base gl-leading-20 gl-text-neutral-0 gl-mt-2 gl-mb-0 md:gl-text-500-fixed md:gl-leading-28 md:gl-mt-3"
        >
          {{ copy.net }}
        </p>
      </template>
    </template>
    <template #visualisation>
      <FrameVisualisation :value="visualisation.value" :progress="progress" :label="visualisation.visualisationLabel" />
    </template>
  </ContentFrame>
</template>
