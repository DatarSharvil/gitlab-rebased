<script setup lang="ts">
import { computed } from 'vue';

interface Props {
  entityName: string;
  src?: string | null;
  size: 24 | 32 | 40 | 44 | 48 | 64;
}

const props = defineProps<Props>();

const SIZE_CLASSES = {
  24: 'gl-w-6 gl-h-6 gl-text-xs',
  32: 'gl-w-7 gl-h-7 gl-text-sm gl-leading-16',
  40: 'gl-w-8 gl-h-8 gl-text-base gl-leading-20',
  44: 'gl-w-[44px] gl-h-[44px] gl-text-base gl-leading-20',
  48: 'gl-w-9 gl-h-9 gl-text-lg gl-leading-24',
  64: 'gl-w-11 gl-h-11 gl-text-size-h2 gl-leading-28',
} as const;

const TINTS = [
  'bg-(--gl-avatar-fallback-background-color-red) text-(--gl-avatar-fallback-text-color-red)',
  'bg-(--gl-avatar-fallback-background-color-orange) text-(--gl-avatar-fallback-text-color-orange)',
  'bg-(--gl-avatar-fallback-background-color-green) text-(--gl-avatar-fallback-text-color-green)',
  'bg-(--gl-avatar-fallback-background-color-blue) text-(--gl-avatar-fallback-text-color-blue)',
  'bg-(--gl-avatar-fallback-background-color-purple) text-(--gl-avatar-fallback-text-color-purple)',
  'bg-(--gl-avatar-fallback-background-color-neutral) text-(--gl-avatar-fallback-text-color-neutral)',
] as const;

const initials = computed(() => {
  const parts = props.entityName
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .slice(0, 2);
  return parts.map((part) => part.charAt(0).toUpperCase()).join('') || '?';
});

const tint = computed(() => {
  let hash = 0;
  for (const character of props.entityName) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return TINTS[hash % TINTS.length];
});
</script>

<template>
  <img
    v-if="src"
    :src="src"
    :alt="entityName"
    :width="size"
    :height="size"
    loading="lazy"
    decoding="async"
    :class="[SIZE_CLASSES[size], 'gl-rounded-full ring-1 ring-(--gl-avatar-border-color-default)']"
  />
  <div
    v-else
    role="img"
    :aria-label="entityName"
    :class="[
      SIZE_CLASSES[size],
      tint,
      'gl-flex gl-items-center gl-justify-center gl-rounded-full gl-font-bold gl-select-none ring-1 ring-(--gl-avatar-border-color-default)',
    ]"
  >
    {{ initials }}
  </div>
</template>
