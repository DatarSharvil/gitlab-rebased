<script setup lang="ts">
import { computed } from 'vue';

interface Props {
  username: string;
  avatarUrl?: string | null;
  size: 24 | 32 | 40 | 48 | 64;
}

const props = defineProps<Props>();

const SIZE_CLASSES = {
  24: 'w-6 h-6 text-[10px]',
  32: 'w-8 h-8 text-xs',
  40: 'w-10 h-10 text-sm',
  48: 'w-12 h-12 text-base',
  64: 'w-16 h-16 text-xl',
} as const;

const TINTS = [
  'bg-rose-500',
  'bg-amber-500',
  'bg-emerald-500',
  'bg-sky-500',
  'bg-violet-500',
  'bg-fuchsia-500',
] as const;

const initials = computed(() => {
  const parts = props.username
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .slice(0, 2);
  return parts.map((part) => part.charAt(0).toUpperCase()).join('') || '?';
});

const tint = computed(() => {
  let hash = 0;
  for (const character of props.username) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return TINTS[hash % TINTS.length];
});
</script>

<template>
  <img
    v-if="avatarUrl"
    :src="avatarUrl"
    :alt="username"
    :width="size"
    :height="size"
    loading="lazy"
    decoding="async"
    :class="[SIZE_CLASSES[size], 'rounded-full ring-1 ring-neutral-300 dark:ring-neutral-600']"
  />
  <div
    v-else
    role="img"
    :aria-label="username"
    :class="[
      SIZE_CLASSES[size],
      tint,
      'flex items-center justify-center rounded-full font-semibold text-white select-none ring-1 ring-neutral-300 dark:ring-neutral-600',
    ]"
  >
    {{ initials }}
  </div>
</template>
