<script setup lang="ts">
// PROTOTYPE, throwaway: the reference's record-set grid, meter and footer line.
import { css, ORANGE, PINK, PURPLE } from '~/web/index/palette';

const {
  names,
  counts,
  current = undefined,
  held = false,
  share,
} = defineProps<{
  names: readonly string[];
  counts: readonly (number | undefined)[];
  current?: number;
  held?: boolean;
  share: number;
}>();

const METER = `linear-gradient(90deg, ${css(ORANGE)}, ${css(PINK)}, ${css(PURPLE)})`;
</script>

<template>
  <ol
    class="gl-mt-7 gl-grid max-w-[900px] grid-cols-1 gap-x-[28px] gap-y-[8px] gl-font-monospace text-[13px] md:grid-cols-[repeat(auto-fill,minmax(250px,1fr))]"
  >
    <li
      v-for="(name, index) of names"
      :key="name"
      :class="[
        'gl-flex gl-items-center gl-justify-between gl-gap-3 border-t border-[rgba(255,255,255,.1)] py-[10px] transition-colors duration-500',
        counts[index] !== undefined || index === current ? 'text-(--mute)' : 'text-[#5a5670]',
      ]"
    >
      <span class="gl-truncate">{{ name }}</span>
      <b v-if="counts[index] !== undefined" class="gl-font-normal text-(--ink) tabular-nums">
        {{ counts[index]?.toLocaleString('en') }}
      </b>
      <i v-else-if="index === current" :class="['prototype-on', held && 'prototype-held']" aria-hidden="true" />
    </li>
  </ol>
  <div class="gl-relative mt-[26px] h-[2px] max-w-[900px] gl-overflow-hidden bg-[rgba(255,255,255,.1)]">
    <i
      class="gl-absolute inset-y-[0] left-[0] transition-[width] duration-500 motion-reduce:transition-none"
      :style="{ width: `${Math.round(share * 1000) / 10}%`, background: METER }"
    />
  </div>
  <div
    class="mt-[24px] gl-flex min-h-[46px] gl-flex-wrap gl-items-center gap-x-[18px] gap-y-3 text-[12px] text-(--mute) [&>span]:gl-font-monospace"
  >
    <slot />
  </div>
</template>

<style scoped>
.prototype-on {
  display: inline-block;
  width: 7px;
  height: 7px;
  background: rgb(255 138 58);
  animation: prototype-blink 1s steps(2) infinite;
}

.prototype-held {
  opacity: 0.6;
  animation: none;
}

@keyframes prototype-blink {
  50% {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .prototype-on {
    animation: none;
  }
}
</style>
