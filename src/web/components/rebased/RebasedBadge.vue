<script setup lang="ts">
import type { BadgeVariant } from './badge';

const { variant = 'neutral' } = defineProps<{ variant?: BadgeVariant }>();

const VARIANTS = {
  neutral: 'bg-(--gl-badge-neutral-background-color-default) text-(--gl-badge-neutral-text-color-default)',
  info: 'bg-(--gl-badge-info-background-color-default) text-(--gl-badge-info-text-color-default)',
  success: 'bg-(--gl-badge-success-background-color-default) text-(--gl-badge-success-text-color-default)',
  danger: 'bg-(--gl-badge-danger-background-color-default) text-(--gl-badge-danger-text-color-default)',
  tier: 'bg-(--gl-badge-tier-background-color-default) text-(--gl-badge-tier-text-color-default)',
} as const;
</script>

<template>
  <span
    class="gl-inline-flex gl-items-center gl-justify-center gl-gap-2 gl-px-2-5 gl-py-1 gl-rounded-full gl-text-sm gl-leading-16 gl-font-normal gl-whitespace-nowrap forced-colors:gl-border-1 gl-transition gl-duration-medium gl-ease"
    :class="VARIANTS[variant]"
  >
    <slot />
  </span>
</template>
