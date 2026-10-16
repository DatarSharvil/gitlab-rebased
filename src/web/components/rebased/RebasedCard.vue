<script setup lang="ts">
import { type CardPadding, type CardRadius, type CardSurface, cardClasses } from './card';

const {
  surface = 'default',
  padding = 'default',
  radius = undefined,
} = defineProps<{ surface?: CardSurface; padding?: CardPadding; radius?: CardRadius }>();
</script>

<template>
  <div :class="cardClasses({ surface, padding, radius })">
    <slot />
  </div>
</template>
