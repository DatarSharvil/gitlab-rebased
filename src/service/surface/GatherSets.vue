<script setup lang="ts">
import { css, ORANGE, PINK, PURPLE } from '~/web/index/palette';
import type { Treatment } from './treatment';

const {
  share,
  sets = undefined,
  treatment = 'today',
} = defineProps<{
  share: number;
  sets?: readonly { name: string; tallies?: readonly { label: string; count: number }[] }[];
  treatment?: Treatment;
}>();

const METER = `linear-gradient(90deg, ${css(ORANGE)}, ${css(PINK)}, ${css(PURPLE)})`;
</script>

<template>
  <div :class="treatment === 'new' ? 'rb-sets' : 'gl-mt-7 max-w-[900px]'">
    <ol
      v-if="sets"
      class="gl-mb-6 gl-grid gl-grid-cols-1 gap-x-[28px] gl-font-monospace gl-text-sm md:grid-cols-[repeat(auto-fill,minmax(250px,1fr))]"
    >
      <li
        v-for="{ name, tallies } of sets"
        :key="name"
        :class="[
          'gl-border-t gl-py-3 border-[rgba(255,255,255,.1)] text-(--mute) gl-transition-opacity gl-duration-slow',
          !tallies && 'gl-opacity-5',
        ]"
      >
        <span class="gl-block gl-truncate">{{ name }}</span>
        <span v-for="tally of tallies" :key="tally.label" class="gl-mr-4 gl-inline-block">
          <b class="gl-font-normal text-(--ink) tabular-nums">{{ tally.count.toLocaleString('en') }}</b>
          {{ tally.label }}
        </span>
      </li>
    </ol>
    <template v-if="treatment === 'new'">
      <p role="status" class="status"><slot /></p>
      <div class="beside"><slot name="beside" /></div>
    </template>
    <template v-else>
      <div aria-hidden="true" class="h-[2px] gl-overflow-hidden bg-[rgba(255,255,255,.1)]">
        <div
          class="gl-h-full gl-transition-all gl-duration-slow motion-reduce:gl-transition-none"
          :style="{ width: `${Math.round(share * 100)}%`, background: METER }"
        />
      </div>
      <div class="gl-mt-6 gl-flex gl-min-h-8 gl-flex-wrap gl-items-center gl-gap-x-5 gl-gap-y-3">
        <p
          role="status"
          class="gl-flex gl-flex-wrap gl-gap-x-5 gl-font-monospace gl-text-sm text-(--mute) empty:gl-hidden"
        >
          <slot />
        </p>
        <slot name="beside" />
      </div>
    </template>
  </div>
</template>
