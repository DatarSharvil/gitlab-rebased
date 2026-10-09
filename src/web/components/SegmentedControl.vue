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
    group: 'flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1',
    button: 'px-4 py-2 text-sm rounded-md flex-1 sm:flex-auto',
    chosen: 'bg-blue-500 text-white shadow-sm',
    other:
      'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
  },
  separate: {
    group: 'flex gap-2',
    button: 'px-4 py-2 text-sm rounded-lg',
    chosen: 'bg-blue-500 text-white',
    other:
      'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
  },
  compact: {
    group: 'flex gap-1',
    button: 'px-2 py-1 text-xs rounded-md',
    chosen: 'bg-blue-500 text-white',
    other:
      'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-300 dark:hover:bg-neutral-700',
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
        'font-medium transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
        look.button,
        chosen === option.value ? look.chosen : look.other,
      ]"
      @click="chosen = option.value"
    >
      {{ option.label }}
    </button>
  </div>
</template>
