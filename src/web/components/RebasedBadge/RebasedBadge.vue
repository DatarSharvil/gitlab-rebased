<script setup lang="ts">
import { type BadgeVariant, badgeClasses } from './badge';

const { variant = 'neutral' } = defineProps<{ variant?: BadgeVariant }>();
</script>

<template>
  <span :class="badgeClasses(variant)">
    <slot />
  </span>
</template>
