<script setup lang="ts" generic="Choice extends string">
import RebasedButton from '../RebasedButton/RebasedButton.vue';

const props = withDefaults(
  defineProps<{
    options: readonly { value: Choice; text: string }[];
    look?: 'separate' | 'joined' | 'compact';
  }>(),
  { look: 'separate' },
);

const chosen = defineModel<Choice>({ required: true });
</script>

<template>
  <div
    :class="
      props.look === 'joined'
        ? 'gl-flex [&>*]:gl-flex-1 sm:[&>*]:gl-flex-none [&>*:not(:first-child)]:-gl-ml-px [&>*:not(:first-child)]:gl-rounded-l-none [&>*:not(:last-child)]:gl-rounded-r-none'
        : props.look === 'compact'
          ? 'gl-flex gl-gap-2'
          : 'gl-flex gl-gap-3'
    "
  >
    <RebasedButton
      v-for="option in props.options"
      :key="option.value"
      :size="props.look === 'compact' ? 'small' : 'medium'"
      :selected="chosen === option.value"
      :aria-pressed="chosen === option.value"
      @click="chosen = option.value"
    >
      {{ option.text }}
    </RebasedButton>
  </div>
</template>
