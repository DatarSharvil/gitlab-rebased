<script setup lang="ts">
import { STORY_INKS } from '../index/palette';

const { year } = defineProps<{ year: number | string }>();
</script>

<template>
  <h1 class="cover-headline text-(--ink)" :style="STORY_INKS">
    <span class="gl-block">Rebased</span>{{ ' ' }}<span class="gl-block text-(--orange)">{{ year }}</span>
  </h1>
</template>
