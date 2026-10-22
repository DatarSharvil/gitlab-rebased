<script setup lang="ts" generic="Choice extends string">
import RebasedIcon from '../RebasedIcon/RebasedIcon.vue';
import { FORM_SELECT, type FormSelectOption } from './formSelect';

defineProps<{ label: string; options: readonly FormSelectOption<Choice>[]; disabled?: boolean }>();

const selected = defineModel<Choice>({ required: true });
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
