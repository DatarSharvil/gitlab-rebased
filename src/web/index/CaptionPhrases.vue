<script setup lang="ts">
import { computed } from 'vue';
import { letGoOfPointer } from './game/input';
import { linkRuns, type ShownPhrase } from './phrases';

const { phrases } = defineProps<{ phrases: readonly ShownPhrase[] }>();

const runs = computed(() => linkRuns(phrases));

const textOf = (phrase: ShownPhrase) => (typeof phrase === 'string' ? phrase : phrase.text);

const boxed = (phrase: ShownPhrase) => typeof phrase !== 'string' && (phrase.key || phrase.running === true);
</script>

<template>
  <template v-for="(run, runIndex) in runs" :key="runIndex">
    <a v-if="run.href" :href="run.href" target="_blank" rel="noopener noreferrer" @click="letGoOfPointer">
      <template v-for="(phrase, index) in run.phrases" :key="index">
        <b v-if="boxed(phrase)">{{ textOf(phrase) }}</b>
        <template v-else>{{ textOf(phrase) }}</template>
      </template>
      <span class="gl-sr-only"> (opens in a new tab)</span>
    </a>
    <template v-else>
      <template v-for="(phrase, index) in run.phrases" :key="index">
        <b v-if="boxed(phrase)">{{ textOf(phrase) }}</b>
        <template v-else>{{ textOf(phrase) }}</template>
      </template>
    </template>
  </template>
</template>

<style scoped>
a {
  pointer-events: auto;
  color: inherit;
  text-decoration: underline;
  text-decoration-thickness: max(1px, 0.06em);
  text-underline-offset: 0.12em;
}
a b {
  text-decoration: inherit;
}
a:hover {
  text-decoration-thickness: max(2px, 0.1em);
}
a:focus-visible {
  outline: 2px solid currentcolor;
  outline-offset: 2px;
}
</style>
