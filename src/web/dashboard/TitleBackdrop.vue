<script setup lang="ts">
import { useDarkMode } from '../components/composables/useDarkMode';
import StoryCanvas from '../index/StoryCanvas.vue';
import { TITLE_BACKDROP } from './titleBackdrop';

const dark = useDarkMode();
</script>

<template>
  <div class="gl-absolute gl-inset-x-0 gl-top-0 -z-1 gl-h-svh opacity-50 mask-b-from-40%">
    <StoryCanvas v-if="dark" :stages="TITLE_BACKDROP" :frame="0" :progress="0" />
  </div>
</template>
