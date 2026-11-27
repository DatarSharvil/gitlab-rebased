<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useOwning } from '../index/invitation';
import RebasedDisclosureDropdown from './rebased/RebasedDisclosureDropdown.vue';
import { type YearAt, yearMenuOf } from './yearMenu';

const { years, year } = defineProps<{ years: readonly YearAt[]; year: string }>();

const owning = useOwning();
const hydrated = ref(false);

onMounted(() => {
  hydrated.value = true;
});

const items = computed(() => yearMenuOf(years, year, { gatherAnother: hydrated.value && owning.value }));
</script>

<template>
  <RebasedDisclosureDropdown v-if="items" :toggle-text="year" :items="items" placement="bottom-end" />
  <span
    v-else
    class="gl-px-4 gl-font-monospace gl-font-[500] text-[12px] leading-none tracking-[0.08em] text-(--kit-fg)"
    >{{
      year
    }}</span
  >
</template>
