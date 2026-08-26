<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { audioManager } from "../lib/audioManager";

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

// Sync state on mount
onMounted(async () => {
    isPlaying.value = audioManager.isPlaying;

    // Check if music should auto-start based on preference
    const pref = audioManager.loadPreference();
    if (pref === true && !audioManager.isPlaying) {
        await audioManager.start();
        isPlaying.value = true;
    }
});

// Keep local state in sync (for when navigating between pages)
const syncInterval = ref<ReturnType<typeof setInterval> | null>(null);
onMounted(() => {
    syncInterval.value = setInterval(() => {
        isPlaying.value = audioManager.isPlaying;
    }, 500);
});

onUnmounted(() => {
    if (syncInterval.value) {
        clearInterval(syncInterval.value);
    }
});
</script>

<template>
    <button
        :disabled="isLoading"
        class="p-2 rounded-full bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200 disabled:opacity-50 disabled:cursor-wait"
        :title="isLoading ? 'Loading...' : isPlaying ? 'Mute music' : 'Play music'"
        aria-label="Toggle music"
        @click="toggleMusic"
    >
        <span v-if="isLoading" class="text-lg animate-pulse">⏳</span>
        <span v-else-if="isPlaying" class="text-lg">🔊</span>
        <span v-else class="text-lg">🔇</span>
    </button>
</template>
