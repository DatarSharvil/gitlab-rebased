<script setup lang="ts">
import { computed } from 'vue';
import ContentFrame from './ContentFrame.vue';
import { collaboratorsBlocks, collaboratorsFrameCopy } from './collaboratorsFrame';
import FrameFigure from './FrameFigure.vue';
import FrameVisualisation from './FrameVisualisation.vue';

const {
  uniqueCollaborators,
  progress,
  flip = false,
} = defineProps<{
  uniqueCollaborators: number;
  progress: number;
  flip?: boolean;
}>();

const copy = computed(() => collaboratorsFrameCopy(uniqueCollaborators));
const blocks = computed(() => collaboratorsBlocks({ uniqueCollaborators }));
</script>

<template>
  <ContentFrame :flip="flip">
    <template #lead>You collaborated with</template>
    <template #copy>
      <FrameFigure :value="uniqueCollaborators" :progress="progress" />
      <p class="gl-mb-5 gl-mt-5 gl-text-subtle">{{ copy.unit }}</p>
      <p v-if="copy.cheer" class="gl-mb-0 gl-max-w-[26ch] gl-text-600 gl-font-semibold gl-leading-28">
        {{ copy.cheer }}
      </p>
    </template>
    <template #visualisation>
      <FrameVisualisation v-bind="blocks" :progress="progress" />
    </template>
  </ContentFrame>
</template>
