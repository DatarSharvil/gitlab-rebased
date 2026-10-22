<script setup lang="ts">
import { computed, useSlots } from 'vue';
import type { IconName } from '../RebasedIcon/icon';
import RebasedIcon from '../RebasedIcon/RebasedIcon.vue';
import { type ButtonCategory, type ButtonSize, type ButtonVariant, buttonClasses } from './button';

const props = withDefaults(
  defineProps<{
    variant?: ButtonVariant;
    category?: ButtonCategory;
    size?: ButtonSize;
    selected?: boolean;
    icon?: IconName;
    href?: string;
    target?: string;
    rel?: string;
    type?: 'button' | 'submit';
    disabled?: boolean;
    loading?: boolean;
  }>(),
  {
    variant: 'default',
    category: 'primary',
    size: 'medium',
    selected: false,
    icon: undefined,
    href: undefined,
    target: undefined,
    rel: undefined,
    type: 'button',
    disabled: false,
    loading: false,
  },
);

const slots = useSlots();

const classes = computed(() =>
  buttonClasses({
    variant: props.variant,
    category: props.category,
    size: props.size,
    selected: props.selected,
    iconOnly: !slots.default,
  }),
);
</script>

<template>
  <a v-if="href" :href="href" :target="target" :rel="rel" :class="classes">
    <slot name="icon"><RebasedIcon v-if="icon" :name="icon" /></slot>
    <slot />
  </a>
  <button v-else :type="type" :disabled="disabled || loading" :aria-busy="loading || undefined" :class="classes">
    <RebasedIcon v-if="loading" name="spinner" class="gl-animate-spin" />
    <slot v-else name="icon"><RebasedIcon v-if="icon" :name="icon" /></slot>
    <slot />
  </button>
</template>
