<script setup lang="ts">
import { type BadgeVariant, badgeClasses } from './badge';

const { variant = 'neutral', href = undefined } = defineProps<{ variant?: BadgeVariant; href?: string }>();
</script>

<template>
  <component
    :is="href ? 'a' : 'span'"
    :href="href"
    :target="href && '_blank'"
    :rel="href && 'noopener noreferrer'"
    :class="badgeClasses({ variant, linked: Boolean(href) })"
  >
    <slot />
  </component>
</template>
