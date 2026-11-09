<script setup lang="ts">
import { computed, useId } from 'vue';
import type { ArchetypeKey } from '../../index/archetype';
import { css, type Rgb } from '../../index/palette';
import { emblemArt } from './emblems';
import { EMBLEM_VIEW } from './readerCard';

const { archetype } = defineProps<{ archetype: ArchetypeKey }>();

const id = useId();

const layers = computed(() =>
  emblemArt(archetype).map(({ d, paint, alpha }, index) => ({
    d,
    alpha,
    gradient: 'stops' in paint ? { id: `${id}-${index}`, ...paint } : undefined,
    fill: 'stops' in paint ? `url(#${id}-${index})` : css(paint as Rgb),
  })),
);
</script>

<template>
  <svg
    aria-hidden="true"
    :viewBox="`${EMBLEM_VIEW.x} ${EMBLEM_VIEW.y} ${EMBLEM_VIEW.width} ${EMBLEM_VIEW.height}`"
    shape-rendering="crispEdges"
  >
    <defs>
      <template v-for="layer in layers" :key="layer.d">
        <linearGradient
          v-if="layer.gradient"
          :id="layer.gradient.id"
          gradientUnits="userSpaceOnUse"
          :x1="layer.gradient.from.x"
          :y1="layer.gradient.from.y"
          :x2="layer.gradient.to.x"
          :y2="layer.gradient.to.y"
        >
          <stop
            v-for="[ offset, colour ] in layer.gradient.stops"
            :key="offset"
            :offset="offset"
            :stop-color="css(colour)"
          />
        </linearGradient>
      </template>
    </defs>
    <path v-for="layer in layers" :key="layer.d" :d="layer.d" :fill="layer.fill" :fill-opacity="layer.alpha" />
  </svg>
</template>
