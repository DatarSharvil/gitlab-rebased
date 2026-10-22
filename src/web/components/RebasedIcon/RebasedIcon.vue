<script setup lang="ts">
import { type IconName, type IconSize, iconHref } from './icon';

const { name, size = 16 } = defineProps<{ name: IconName; size?: IconSize }>();
</script>

<template>
  <svg aria-hidden="true" :width="size" :height="size" fill="currentColor" class="gl-shrink-0">
    <use :href="iconHref(name)" />
  </svg>
</template>
