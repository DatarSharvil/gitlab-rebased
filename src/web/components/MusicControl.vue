<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { audioManager } from './audioManager';

const isPlaying = ref(false);
const isLoading = ref(false);

const toggleMusic = async () => {
  if (isLoading.value) return;
  isLoading.value = true;
  try {
    isPlaying.value = await audioManager.toggle();
  } finally {
    isLoading.value = false;
  }
};

let syncInterval: ReturnType<typeof setInterval> | undefined;

onMounted(async () => {
  syncInterval = setInterval(() => {
    isPlaying.value = audioManager.isPlaying;
  }, 500);
  isPlaying.value = audioManager.isPlaying;

  if (audioManager.loadPreference() === true && !audioManager.isPlaying) {
    await audioManager.start();
    isPlaying.value = audioManager.isPlaying;
  }
});

onUnmounted(() => {
  clearInterval(syncInterval);
});
</script>

<template>
  <button
    type="button"
    :disabled="isLoading"
    class="gl-inline-flex gl-items-center gl-justify-center gl-h-7 gl-w-7 gl-rounded-full bg-(--gl-button-default-primary-background-color-default) hover:bg-(--gl-button-default-primary-background-color-hover) focus-visible:gl-focus gl-transition-all gl-duration-medium disabled:gl-opacity-5 disabled:gl-cursor-wait"
    :title="isLoading ? 'Loading...' : isPlaying ? 'Mute music' : 'Play music'"
    aria-label="Toggle music"
    @click="toggleMusic"
  >
    <span v-if="isLoading" class="gl-text-500-fixed gl-leading-28">⏳</span>
    <span v-else-if="isPlaying" class="gl-text-500-fixed gl-leading-28">🔊</span>
    <span v-else class="gl-text-500-fixed gl-leading-28">🔇</span>
  </button>
</template>
