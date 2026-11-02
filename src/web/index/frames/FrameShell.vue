<script setup lang="ts">
import { STORY_INKS } from '../palette';
import type { StageSide } from '../stage';

const { side = undefined, pinned = false } = defineProps<{ side?: StageSide; pinned?: boolean }>();

const TEXT_COLUMNS = {
  right: 'md:gl-col-start-1 md:gl-col-end-7',
  left: 'md:gl-col-start-8 md:gl-col-end-13',
} satisfies Record<StageSide, string>;
</script>

<template>
  <div
    :class="[
      'gl-dark-scope gl-relative gl-h-full gl-px-6 bg-(--bg) text-(--ink) gl-antialiased scheme-dark md:gl-px-12',
      side &&
        'gl-grid gl-grid-cols-1 gl-items-center gl-gap-y-5 gl-pt-10 md:gl-grid-cols-12 md:gl-gap-x-6 md:gl-py-13',
      side && (pinned ? 'gl-content-start md:gl-content-center' : 'gl-content-center'),
    ]"
    :style="STORY_INKS"
  >
    <template v-if="side">
      <div :class="['gl-w-full gl-min-w-0 md:gl-row-start-1 md:max-w-[min(40vw,520px)]', TEXT_COLUMNS[side]]">
        <slot />
      </div>
      <slot name="aside" />
    </template>
    <slot v-else />
  </div>
</template>
