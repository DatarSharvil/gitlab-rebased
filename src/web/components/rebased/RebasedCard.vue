<script setup lang="ts">
import { computed, ref, useSlots } from 'vue';
import { type CardPadding, type CardVariant, cardClasses, cardHeading, nextFiltersId } from './card';
import RebasedButton from './RebasedButton.vue';

const {
  variant = 'default',
  padding = 'default',
  title = undefined,
  description = undefined,
  headingLevel = 3,
} = defineProps<{
  variant?: CardVariant;
  padding?: CardPadding;
  title?: string;
  description?: string;
  headingLevel?: 2 | 3 | 4;
}>();

const slots = useSlots();

const filtersId = nextFiltersId();
const filtersShown = ref(false);

const heading = computed(() => cardHeading(variant));

const hasHeader = computed(() =>
  Boolean(title || description || slots.header || slots.title || slots.actions || slots.filters),
);
</script>

<template>
  <div :class="cardClasses({ variant, padding })">
    <div v-if="hasHeader" class="gl-flex gl-flex-wrap gl-items-center gl-justify-between gl-gap-5 gl-mb-5">
      <slot name="header">
        <div>
          <component :is="`h${headingLevel}`" :class="heading.title">
            <slot name="title">{{ title }}</slot>
          </component>
          <p v-if="description" :class="heading.description">{{ description }}</p>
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
