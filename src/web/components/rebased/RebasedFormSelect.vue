<script setup lang="ts" generic="Choice extends string">
import type { FormSelectOption } from './formSelect';
import RebasedIcon from './RebasedIcon.vue';

defineProps<{ label: string; options: readonly FormSelectOption<Choice>[]; disabled?: boolean }>();

const selected = defineModel<Choice>({ required: true });

const FORM_SELECT = [
  'gl-appearance-none gl-w-full gl-h-7 gl-pl-4 gl-pr-8 gl-truncate gl-cursor-pointer [color-scheme:var(--kit-scheme)]',
  'gl-font-monospace gl-font-[500] text-[12px] leading-none tracking-[0.08em] text-(--kit-fg)',
  'peer gl-border-1 rounded-none border-(--kit-line) bg-(--kit-ground) hover:border-(--kit-line-strong)',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--kit-acc)',
  'disabled:bg-transparent disabled:text-(--kit-fg3) disabled:border-(--kit-line) disabled:gl-cursor-not-allowed',
  'gl-transition-colors gl-duration-medium gl-ease',
].join(' ');
</script>

<template>
  <label class="gl-relative gl-inline-flex gl-items-center gl-min-w-0">
    <span class="gl-sr-only">{{ label }}</span>
    <select v-model="selected" :disabled="disabled" :class="FORM_SELECT">
      <option v-for="option in options" :key="option.value" :value="option.value">{{ option.text }}</option>
    </select>
    <RebasedIcon
      name="chevron-down"
      class="gl-absolute gl-right-3 gl-pointer-events-none text-(--kit-fg2) peer-disabled:text-(--kit-fg3)"
    />
  </label>
</template>
