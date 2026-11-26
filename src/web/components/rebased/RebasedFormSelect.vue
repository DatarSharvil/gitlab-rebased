<script setup lang="ts" generic="Choice extends string">
import type { FormSelectOption } from './formSelect';
import RebasedIcon from './RebasedIcon.vue';

defineProps<{ label: string; options: readonly FormSelectOption<Choice>[]; disabled?: boolean }>();

const selected = defineModel<Choice>({ required: true });

const FORM_SELECT = [
  'gl-appearance-none gl-w-full gl-h-7 gl-pl-4 gl-pr-8 gl-text-base gl-leading-20 gl-text-default gl-truncate gl-cursor-pointer',
  'peer gl-border-1 gl-border-control gl-rounded-lg gl-bg-control-default focus-visible:gl-focus',
  'disabled:gl-bg-control-disabled disabled:gl-text-disabled disabled:gl-cursor-not-allowed',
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
      class="gl-absolute gl-right-3 gl-pointer-events-none gl-text-subtle peer-disabled:gl-text-disabled"
    />
  </label>
</template>
