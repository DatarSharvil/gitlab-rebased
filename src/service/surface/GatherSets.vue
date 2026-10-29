<script setup lang="ts">
const { sets = undefined } = defineProps<{
  sets?: readonly { name: string; tallies?: readonly { label: string; count: number }[] }[];
}>();
</script>

<template>
  <div class="gl-mt-7 max-w-[900px]">
    <ol
      v-if="sets"
      class="gl-mb-6 gl-grid gl-grid-cols-1 gap-x-[28px] gl-font-monospace gl-text-sm md:grid-cols-[repeat(auto-fill,minmax(250px,1fr))]"
    >
      <li
        v-for="{ name, tallies } of sets"
        :key="name"
        :class="[
          'gl-border-t gl-border-subtle gl-py-3 text-(--mute) gl-transition-opacity gl-duration-slow',
          !tallies && 'gl-opacity-5',
        ]"
      >
        <span class="gl-block gl-truncate">{{ name }}</span>
        <span v-for="tally of tallies" :key="tally.label" class="gl-mr-4 gl-inline-block">
          <b class="gl-font-normal text-(--ink) tabular-nums">{{ tally.count.toLocaleString('en') }}</b>
          {{ tally.label }}
        </span>
      </li>
    </ol>
    <div class="gl-flex gl-min-h-8 gl-flex-wrap gl-items-center gl-gap-x-5 gl-gap-y-3">
      <p
        role="status"
        class="gl-flex gl-flex-wrap gl-gap-x-5 gl-font-monospace gl-text-sm text-(--mute) empty:gl-hidden"
      >
        <slot />
      </p>
      <slot name="beside" />
    </div>
  </div>
</template>
