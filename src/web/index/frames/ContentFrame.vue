<script setup lang="ts">
import { computed } from 'vue';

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
    class="gl-grid gl-h-svh gl-grid-cols-1 gl-content-center gl-items-center gl-overflow-hidden gap-y-[3vh] gl-pt-[max(9vh,58px)] gl-pr-[max(8vw,1rem)] gl-pb-[max(11vh,96px)] gl-pl-[max(6vw,1rem)] md:gl-grid-cols-12 md:gap-x-[2vw] md:gl-px-[6vw] md:gl-pt-[max(11vh,70px)] md:gl-pb-[max(10vh,96px)]"
  >
    <div :class="cells.copy">
      <p v-if="slots.lead" class="gl-mb-4 gl-text-sm gl-leading-20 gl-text-subtle md:gl-mb-[clamp(22px,5vh,56px)]">
        <slot name="lead" />
      </p>
      <slot name="copy" />
    </div>
    <div data-blocks :class="cells.visualisation" />
  </div>
</template>
