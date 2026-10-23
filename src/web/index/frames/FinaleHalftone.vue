<script setup lang="ts">
import { computed, useId } from 'vue';
import { css, HALFTONE_INKS } from '../palette';
import { HALFTONE_VIEW, halftoneDots } from './finaleFrame';

/** `mirrored` grows the dots right to left, and runs the ink the other way. */
const { mirrored = false } = defineProps<{ mirrored?: boolean }>();

const OFFSETS = [0, 0.34, 0.68, 1];

const id = useId();
const { width, height } = HALFTONE_VIEW;
/** The gradient's run, three blocks long, which the ink slides along once a loop. */
const run = width * 3;
const stops = computed(() =>
  HALFTONE_INKS[mirrored ? 'mirrored' : 'forward'].map((colour, index) => ({
    colour: css(colour),
    offset: OFFSETS[index],
  })),
);
const dots = computed(() => halftoneDots(mirrored).map(({ x, y, radius }) => ({ x, y, r: radius.toFixed(2) })));
</script>

<template>
  <svg
    aria-hidden="true"
    focusable="false"
    class="gl-hidden gl-overflow-hidden forced-colors:[forced-color-adjust:none] md:gl-mx-[0.08em] md:gl-inline-block md:gl-h-[0.64em] md:gl-w-[1.5em]"
    :viewBox="`0 0 ${width} ${height}`"
    preserveAspectRatio="none"
  >
    <defs>
      <linearGradient
        :id="`${id}-ink`"
        gradientUnits="userSpaceOnUse"
        spreadMethod="repeat"
        x1="0"
        y1="0"
        :x2="run"
        :y2="run * 0.18"
      >
        <stop v-for="stop in stops" :key="stop.offset" :offset="stop.offset" :stop-color="stop.colour" />
      </linearGradient>
      <clipPath :id="`${id}-dots`">
        <circle v-for="(dot, index) in dots" :key="index" :cx="dot.x" :cy="dot.y" :r="dot.r" />
      </clipPath>
    </defs>
    <g :clip-path="`url(#${id}-dots)`">
      <rect
        :class="[
          'forced-colors:fill-[CanvasText]',
          mirrored ? 'motion-safe:md:animate-halftone-reverse' : 'motion-safe:md:animate-halftone',
        ]"
        :x="-run"
        y="0"
        :width="run * 2"
        :height="height"
        :fill="`url(#${id}-ink)`"
      />
    </g>
  </svg>
</template>
