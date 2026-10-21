<script setup lang="ts">
import { computed } from 'vue';
import { contentFrameCells } from './contentFrame';

const { flip = false } = defineProps<{ flip?: boolean }>();

const slots = defineSlots<{ lead?(): unknown; copy(): unknown; visualisation(): unknown }>();

const cells = computed(() => contentFrameCells(flip));
</script>

<template>
  <div
    class="gl-grid gl-h-svh gl-grid-cols-1 gl-content-center gl-items-center gl-overflow-hidden gap-y-[3vh] gl-pt-[max(9vh,58px)] gl-pr-[max(8vw,1rem)] gl-pb-[max(11vh,96px)] gl-pl-[max(6vw,1rem)] md:gl-grid-cols-12 md:gap-x-[2vw] md:gl-px-[6vw] md:gl-pt-[max(11vh,70px)] md:gl-pb-[max(10vh,96px)]"
  >
    <div :class="cells.copy">
      <p
        v-if="slots.lead"
        class="gl-mb-4 gl-text-sm gl-leading-20 gl-text-brand-gray-02 md:gl-mb-[clamp(22px,5vh,56px)]"
      >
        <slot name="lead" />
      </p>
      <slot name="copy" />
    </div>
    <div :class="cells.visualisation">
      <slot name="visualisation" />
    </div>
  </div>
</template>
