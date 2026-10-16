<script setup lang="ts">
import { type CardPadding, type CardRadius, type CardVariant, cardClasses } from './card';

const {
  variant = 'default',
  padding = 'default',
  radius = undefined,
} = defineProps<{ variant?: CardVariant; padding?: CardPadding; radius?: CardRadius }>();
</script>

<template>
  <div :class="cardClasses({ variant, padding, radius })">
    <slot />
  </div>
</template>
