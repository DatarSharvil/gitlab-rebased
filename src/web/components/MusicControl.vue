<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { audioManager } from './audioManager';
import RebasedButton from './rebased/RebasedButton.vue';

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
  <RebasedButton
    icon="volume-up"
    :selected="isPlaying"
    :loading="isLoading"
    :aria-pressed="isPlaying"
    aria-label="Music"
    :title="isLoading ? 'Loading…' : isPlaying ? 'Mute music' : 'Play music'"
    @click="toggleMusic"
  />
</template>
