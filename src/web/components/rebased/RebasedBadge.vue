<script setup lang="ts">
import type { BadgeVariant } from './badge';

const { variant = 'neutral' } = defineProps<{ variant?: BadgeVariant }>();

const VARIANTS = {
  neutral: 'text-(--kit-fg2) border-(--kit-line)',
  info: 'text-(--kit-info) border-current',
  success: 'text-(--kit-success) border-current',
  danger: 'text-(--kit-danger) border-current',
  tier: 'text-(--kit-tier) border-current',
  accent: 'text-(--kit-acc) border-current',
} as const;
</script>

<template>
  <span
    class="gl-inline-flex gl-items-center gl-justify-center gl-gap-2 gl-px-2-5 gl-py-2 gl-border-1 rounded-none gl-font-monospace gl-font-[500] text-[11px] leading-none tracking-[0.06em] gl-whitespace-nowrap gl-transition gl-duration-medium gl-ease"
    :class="VARIANTS[variant]"
  >
    <slot />
  </span>
</template>
