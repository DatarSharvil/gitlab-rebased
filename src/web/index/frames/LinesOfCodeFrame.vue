<script setup lang="ts">
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import { counted, plural } from './frameCopy';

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
</script>

<template>
  <ContentFrame :flip="flip">
    <template #lead>Your fingers typed</template>
    <template #copy>
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" layout="stacked" />
      <template v-else>
        <FrameFigure :value="totalLinesAdded" :progress="progress" />
        <p
          class="gl-text-size-h2 gl-leading-28 gl-font-bold gl-text-default gl-mt-3 gl-mb-0 md:gl-text-size-h-display md:gl-leading-36 md:gl-mt-4"
        >
          {{ plural(totalLinesAdded, 'line added', 'lines added') }}
        </p>
        <p
          class="gl-text-base gl-leading-20 gl-text-subtle gl-mt-4 gl-mb-0 md:gl-text-size-h2 md:gl-leading-28 md:gl-mt-5"
        >
          {{ counted(totalLinesDeleted, 'line') }} deleted
        </p>
        <p
          class="gl-text-base gl-leading-20 gl-text-default gl-mt-2 gl-mb-0 md:gl-text-500-fixed md:gl-leading-28 md:gl-mt-3"
        >
          Net impact: {{ counted(totalLinesAdded - totalLinesDeleted, 'line') }}
        </p>
      </template>
    </template>
  </ContentFrame>
</template>
