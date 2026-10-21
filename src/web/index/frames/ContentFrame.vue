<script setup lang="ts">
import { computed } from 'vue';
import { FRAME_STAGE } from './frameClasses';

const { flip = false } = defineProps<{ flip?: boolean }>();

const slots = defineSlots<{ lead?(): unknown; copy(): unknown }>();

// Copy in columns 1–5 and the blocks' square in 7–12 from md, swapped when flipped; stacked below md.
const COPY = 'gl-w-full gl-min-w-0 gl-justify-self-start md:gl-row-start-1 md:gl-max-w-[27rem]';
const VISUALISATION =
  'gl-relative gl-aspect-square gl-w-[min(100%,28vh)] gl-justify-self-center md:gl-row-start-1 md:gl-w-[min(100%,44vh)]';

const cells = computed(() => ({
  copy: `${COPY} ${flip ? 'md:gl-col-start-8 md:gl-col-end-13' : 'md:gl-col-start-1 md:gl-col-end-6'}`,
  visualisation: `${VISUALISATION} ${flip ? 'md:gl-col-start-1 md:gl-col-end-7' : 'md:gl-col-start-7 md:gl-col-end-13'}`,
}));
</script>

<template>
  <div
    :class="[
      'gl-grid gl-grid-cols-1 gl-content-center gl-items-center gl-gap-y-5 md:gl-grid-cols-12 md:gl-gap-x-6',
      FRAME_STAGE,
    ]"
  >
    <div :class="cells.copy">
      <p v-if="slots.lead" class="gl-mb-4 gl-text-sm gl-leading-20 gl-text-subtle md:gl-mb-8">
        <slot name="lead" />
      </p>
      <slot name="copy" />
    </div>
    <div data-blocks :class="cells.visualisation" />
  </div>
</template>
