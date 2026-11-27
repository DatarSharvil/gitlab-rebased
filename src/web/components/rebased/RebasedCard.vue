<script setup lang="ts">
import { computed, ref, useSlots } from 'vue';
import { type CardPadding, type CardVariant, cardClasses, nextFiltersId } from './card';
import RebasedButton from './RebasedButton.vue';

const {
  variant = 'default',
  padding = 'default',
  title = undefined,
  description = undefined,
} = defineProps<{
  variant?: CardVariant;
  padding?: CardPadding;
  title?: string;
  description?: string;
}>();

const slots = useSlots();

const filtersId = nextFiltersId();
const filtersShown = ref(false);

const hasHeader = computed(() =>
  Boolean(title || description || slots.header || slots.title || slots.actions || slots.filters),
);
</script>

<template>
  <div :class="cardClasses({ variant, padding })">
    <div v-if="hasHeader" class="gl-flex gl-flex-wrap gl-items-center gl-justify-between gl-gap-5 gl-mb-5">
      <slot name="header">
        <div>
          <h2 class="tile-label gl-m-0 gl-text-strong">
            <slot name="title">{{ title }}</slot>
          </h2>
          <p v-if="description" class="gl-mt-2 gl-mb-0 gl-text-sm gl-text-subtle">{{ description }}</p>
        </div>
        <div v-if="slots.actions || slots.filters" class="gl-flex gl-flex-wrap gl-items-center gl-gap-3">
          <slot name="actions" />
          <RebasedButton
            v-if="slots.filters"
            icon="filter"
            :selected="filtersShown"
            :aria-expanded="filtersShown"
            :aria-controls="filtersId"
            @click="filtersShown = !filtersShown"
          >
            Filter
          </RebasedButton>
        </div>
      </slot>
    </div>
    <div
      v-if="slots.filters"
      v-show="filtersShown"
      :id="filtersId"
      class="gl-flex gl-flex-wrap gl-items-center gl-gap-5 gl-mb-5"
    >
      <slot name="filters" />
    </div>
    <slot />
  </div>
</template>
