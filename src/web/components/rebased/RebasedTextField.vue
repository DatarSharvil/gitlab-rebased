<script setup lang="ts">
const {
  rows = undefined,
  type = 'text',
  placeholder = undefined,
} = defineProps<{ rows?: number; type?: 'text' | 'password' | 'search'; placeholder?: string }>();

const typed = defineModel<string>();

const FIELD = [
  'gl-block gl-w-full gl-min-w-0 gl-min-h-7 gl-px-4 gl-appearance-none [color-scheme:var(--kit-scheme)]',
  'gl-font-monospace gl-font-[500] text-[12px] tracking-[0.08em] text-(--kit-fg) placeholder:text-(--kit-fg2)',
  'gl-border-1 rounded-none border-(--kit-line) bg-(--kit-ground) hover:border-(--kit-line-strong)',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--kit-acc)',
  'gl-transition-colors gl-duration-medium gl-ease',
].join(' ');
</script>

<template>
  <textarea
    v-if="rows"
    v-model="typed"
    :rows="rows"
    :placeholder="placeholder"
    :class="[FIELD, 'gl-py-3 leading-[1.6] gl-resize-y']"
  ></textarea>
  <input v-else v-model="typed" :type="type" :placeholder="placeholder" :class="[FIELD, 'leading-none']" />
</template>
