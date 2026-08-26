<script setup lang="ts">
defineProps<{
    title: string;
    methodology: string;
    source: string;
}>();
</script>

<template>
    <div class="group relative inline-block">
        <div class="cursor-help inline-flex items-center">
            <slot></slot>
            <span class="ml-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 text-xs">ⓘ</span>
        </div>
        <div
            class="opacity-0 invisible group-hover:opacity-100 group-hover:visible absolute z-50 w-64 p-4 mt-2 text-sm bg-white dark:bg-neutral-800 rounded-lg shadow-lg border border-neutral-200 dark:border-neutral-800 transition-all duration-200 ease-in-out"
            style="left: 50%; transform: translateX(-50%); min-width: 250px"
        >
            <!-- Add invisible overlay to extend hover area -->
            <div class="absolute -top-2 left-0 right-0 h-2 bg-transparent"></div>

            <h4 class="font-medium text-neutral-900 dark:text-white mb-2">{{ title }}</h4>
            <p class="text-neutral-600 dark:text-neutral-300 mb-2">{{ methodology }}</p>
            <a
                :href="source"
                target="_blank"
                rel="noopener noreferrer"
                class="text-green-600 dark:text-green-400 hover:underline text-xs inline-flex items-center"
            >
                Source
                <svg class="w-3 h-3 ml-1" viewBox="0 0 20 20" fill="currentColor">
                    <path
                        d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z"
                    />
                    <path d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 000-2H5z" />
                </svg>
            </a>
        </div>
    </div>
</template>

<style scoped>
.group:hover > div:last-child {
    display: block;
    pointer-events: auto;
}
</style>
