<script setup lang="ts">
import type { ShownPhrase } from './phrases';

defineProps<{ phrases: readonly ShownPhrase[] }>();
</script>

<template>
  <template v-for="(phrase, index) in phrases" :key="index">
    <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
    <b v-else-if="phrase.key || phrase.running">{{ phrase.text }}</b>
    <template v-else>{{ phrase.text }}</template>
  </template>
</template>
