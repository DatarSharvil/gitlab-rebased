<script setup lang="ts" generic="Choice extends string">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    options: readonly { value: Choice; label: string }[];
    look?: 'separate' | 'joined' | 'compact';
  }>(),
  { look: 'separate' },
);

const chosen = defineModel<Choice>({ required: true });

const LOOKS = {
  joined: {
    group: 'gl-flex gl-rounded-lg gl-bg-strong gl-p-1',
    button:
      'gl-inline-flex gl-items-center gl-justify-center gl-h-[28px] gl-px-4 gl-text-base gl-leading-20 gl-rounded-md gl-flex-1 sm:gl-flex-auto',
    chosen:
      'bg-(--gl-action-selected-background-color-default) text-(--gl-action-selected-foreground-color-default) gl-shadow-sm',
    other: 'gl-text-subtle hover:gl-text-strong hover:bg-(--gl-button-default-primary-background-color-hover)',
  },
  separate: {
    group: 'gl-flex gl-gap-3',
    button: 'gl-inline-flex gl-items-center gl-justify-center gl-h-7 gl-px-4 gl-text-base gl-leading-20 gl-rounded-lg',
    chosen: 'bg-(--gl-action-selected-background-color-default) text-(--gl-action-selected-foreground-color-default)',
    other: 'gl-bg-strong gl-text-default hover:bg-(--gl-button-default-primary-background-color-hover)',
  },
  compact: {
    group: 'gl-flex gl-gap-2',
    button: 'gl-px-3 gl-py-2 gl-text-sm gl-leading-16 gl-rounded-md',
    chosen: 'bg-(--gl-action-selected-background-color-default) text-(--gl-action-selected-foreground-color-default)',
    other: 'gl-bg-strong gl-text-subtle hover:bg-(--gl-button-default-primary-background-color-hover)',
  },
} as const;

const look = computed(() => LOOKS[props.look]);
</script>

<template>
  <div :class="look.group">
    <button
      v-for="option in props.options"
      :key="option.value"
      type="button"
      :class="[
        'gl-font-semibold gl-transition-all gl-duration-medium gl-whitespace-nowrap focus-visible:gl-focus',
        look.button,
        chosen === option.value ? look.chosen : look.other,
      ]"
      @click="chosen = option.value"
    >
      {{ option.label }}
    </button>
  </div>
</template>
