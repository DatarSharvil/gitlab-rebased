<script setup lang="ts">
import { computed } from 'vue';
import type { GatheredYear } from '~/shared/years';
import { rebasedNamed } from './naming';
import YearsHeld from './YearsHeld.vue';

interface Props {
  subject: string;
  year?: string;
  years: readonly GatheredYear[];
}

const { subject, year = undefined, years } = defineProps<Props>();

const named = computed(() => rebasedNamed(year));
</script>

<template>
  <h1 class="gl-text-700-fixed gl-leading-32 gl-font-bold">Nothing here yet</h1>
  <p class="gl-mt-3">There is no {{ named }} for <strong>@{{ subject }}</strong>.</p>
  <template v-if="years.length > 0">
    <p class="gl-mt-5 gl-text-base gl-leading-20 gl-text-subtle">Read one of these instead:</p>
    <div class="gl-mt-3 gl-flex gl-justify-center">
      <YearsHeld :subject="subject" :year="year" :years="years" />
    </div>
  </template>
</template>
