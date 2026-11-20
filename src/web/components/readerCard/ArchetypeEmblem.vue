<script setup lang="ts">
import { computed } from 'vue';
import type { ArchetypeKey } from '../../index/archetype';
import { emblemLayers } from './emblems';
import { EMBLEM_VIEW } from './readerCard';

const { archetype } = defineProps<{ archetype: ArchetypeKey }>();

const layers = computed(() => emblemLayers(archetype));
</script>

<template>
  <svg
    aria-hidden="true"
    :viewBox="`${EMBLEM_VIEW.x} ${EMBLEM_VIEW.y} ${EMBLEM_VIEW.width} ${EMBLEM_VIEW.height}`"
    shape-rendering="crispEdges"
  >
    <path v-for="layer in layers" :key="layer.fill" :d="layer.d" :fill="layer.fill" />
  </svg>
</template>
