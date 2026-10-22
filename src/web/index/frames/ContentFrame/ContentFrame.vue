<script setup lang="ts">
import { FRAME_STAGE } from '../frameClasses';

const slots = defineSlots<{ lead?(): unknown; copy(): unknown }>();

const COPY =
  'gl-w-full gl-min-w-0 gl-justify-self-start md:gl-col-start-1 md:gl-col-end-6 md:gl-row-start-1 md:gl-max-w-[27rem]';
const VISUALISATION =
  'gl-relative gl-aspect-square gl-w-[min(100%,28vh)] gl-justify-self-center md:gl-col-start-7 md:gl-col-end-13 md:gl-row-start-1 md:gl-w-[min(100%,44vh)]';
</script>

<template>
  <div
    :class="[
      'gl-grid gl-grid-cols-1 gl-content-center gl-items-center gl-gap-y-5 md:gl-grid-cols-12 md:gl-gap-x-6',
      FRAME_STAGE,
    ]"
  >
    <div :class="COPY">
      <p v-if="slots.lead" class="gl-mb-4 gl-text-sm gl-leading-20 gl-text-subtle md:gl-mb-8">
        <slot name="lead" />
      </p>
      <slot name="copy" />
    </div>
    <div data-blocks :class="VISUALISATION" />
  </div>
</template>
