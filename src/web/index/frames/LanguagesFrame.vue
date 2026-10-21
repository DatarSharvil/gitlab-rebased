<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import type { StoryFigures } from '../storyFigures';
import ContentFrame from './ContentFrame.vue';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';
import { languagesFrameCopy, languagesVisualisation } from './languagesFrame';

const {
  topLanguages,
  capabilities,
  progress,
  flip = false,
} = defineProps<{
  topLanguages: StoryFigures['topLanguages'];
  capabilities: Pick<RunCapabilities, 'diffStats'>;
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => languagesFrameCopy(topLanguages));

const visualisation = computed(() => languagesVisualisation(topLanguages, capabilities));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #copy>
      <h2 class="gl-mb-3 gl-text-base gl-font-normal gl-leading-20 gl-text-brand-gray-02 md:gl-mb-6 md:gl-text-lg">
        Your top languages
      </h2>
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" tone="inverse" />
      <template v-else>
        <FrameFigure :value="copy.figure" :progress="progress" />
        <p
          class="gl-mb-0 gl-mt-3 gl-text-[clamp(16px,4.6vw,21px)] gl-font-semibold gl-leading-24 md:gl-mt-6 md:gl-text-600 md:gl-leading-32"
        >
          {{ copy.statement }}
        </p>
        <ol
          v-if="copy.runnersUp.length"
          class="gl-m-0 gl-mt-3 gl-flex gl-list-none gl-flex-wrap gl-gap-x-4 gl-gap-y-1 gl-p-0 gl-text-sm gl-leading-20 md:gl-mt-6 md:gl-grid md:gl-grid-cols-2 md:gl-gap-x-5 md:gl-gap-y-3 md:gl-text-base"
        >
          <li v-for="language in copy.runnersUp" :key="language.rank" class="gl-min-w-0 gl-wrap-break-word">
            <span class="gl-text-brand-gray-02">#{{ language.rank }}</span
            >{{ ' ' }} <span class="gl-font-semibold">{{ language.name }}</span
            >{{ ' ' }}
            <span class="gl-whitespace-nowrap gl-text-brand-gray-02">{{ language.files }}</span>
          </li>
        </ol>
      </template>
    </template>
    <template #visualisation>
      <FrameVisualisation :value="visualisation.value" :progress="progress" :label="visualisation.visualisationLabel" />
    </template>
  </ContentFrame>
</template>
