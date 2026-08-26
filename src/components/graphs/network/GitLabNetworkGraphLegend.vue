<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { icons as gitlabIcons } from "./data";

const icons = gitlabIcons;
const isLegendVisible = ref(true);
const isMobile = ref(window.innerWidth < 640);

onMounted(() => {
    const handleResize = () => {
        isMobile.value = window.innerWidth < 640;
        if (!isMobile.value) {
            isLegendVisible.value = true;
        } else {
            isLegendVisible.value = false;
        }
    };

    window.addEventListener("resize", handleResize);
    handleResize();
});

interface Props {
    selectedMrTypes: string[];
    showUserCreatedEpics: boolean;
    showUserCreatedIssues: boolean;
}

const props = defineProps<Props>();

const hasActiveFilters = computed(() => {
    return props.selectedMrTypes.length > 0 || props.showUserCreatedEpics || props.showUserCreatedIssues;
});
</script>

<template>
    <div class="fixed top-20 right-4 z-40 flex flex-col gap-4">
        <!-- Legend Toggle Button (always visible) -->
        <button
            class="ml-auto bg-white dark:bg-neutral-950 rounded-lg shadow-lg p-2 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors duration-200"
            :class="{ 'rotate-180': !isLegendVisible }"
            @click="isLegendVisible = !isLegendVisible"
        >
            <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-6 w-6 text-neutral-600 dark:text-neutral-300"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
            >
                <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
            </svg>
        </button>

        <!-- Legend and Filters with transition -->
        <Transition
            enter-active-class="transition-all duration-300 ease-out"
            leave-active-class="transition-all duration-300 ease-in"
            enter-from-class="translate-x-full opacity-0"
            leave-to-class="translate-x-full opacity-0"
        >
            <div v-show="isLegendVisible" class="flex flex-col gap-4 w-[calc(100vw-2rem)] sm:w-auto max-w-sm">
                <!-- Legend -->
                <div
                    class="bg-white dark:bg-neutral-950 rounded-xl shadow-xl border border-neutral-200 dark:border-neutral-800 p-4 overflow-x-auto"
                >
                    <div class="flex items-center justify-between mb-3">
                        <h3 class="text-sm font-semibold text-neutral-900 dark:text-white">Legend</h3>
                    </div>
                    <div class="space-y-2">
                        <!-- Epic -->
                        <div class="flex items-center gap-2 min-w-max">
                            <div class="flex items-center gap-2">
                                <div
                                    class="w-6 h-6 rounded-full bg-purple-500 dark:bg-purple-600 flex items-center justify-center"
                                >
                                    <component :is="icons.epic" class="fill-white" />
                                </div>
                                <span class="text-sm text-neutral-700 dark:text-neutral-300">Epic</span>
                            </div>
                            <span class="text-xs text-neutral-500 dark:text-neutral-400">(Created by you)</span>
                        </div>

                        <!-- Issue -->
                        <div class="flex items-center gap-2 min-w-max">
                            <div class="flex items-center gap-2">
                                <div
                                    class="w-6 h-6 rounded-full bg-blue-500 dark:bg-blue-600 flex items-center justify-center"
                                >
                                    <component :is="icons.issue" class="fill-white" />
                                </div>
                                <span class="text-sm text-neutral-700 dark:text-neutral-300">Issue</span>
                            </div>
                            <span class="text-xs text-neutral-500 dark:text-neutral-400">(Created by you)</span>
                        </div>

                        <!-- Merge Request -->
                        <div class="flex items-center gap-2 min-w-max">
                            <div class="flex items-center gap-2">
                                <div
                                    class="w-6 h-6 rounded-full bg-green-500 dark:bg-green-600 flex items-center justify-center"
                                >
                                    <component :is="icons.mr" class="fill-white" />
                                </div>
                                <span class="text-sm text-neutral-700 dark:text-neutral-300">Merge Request</span>
                            </div>
                        </div>

                        <!-- Related -->
                        <div class="flex items-center gap-2 min-w-max">
                            <div class="flex items-center gap-2">
                                <div
                                    class="w-6 h-6 rounded-full bg-neutral-400 dark:bg-neutral-600 flex items-center justify-center"
                                >
                                    <component :is="icons.mr" class="fill-white" />
                                </div>
                                <div
                                    class="w-6 h-6 rounded-full bg-neutral-400 dark:bg-neutral-600 flex items-center justify-center"
                                >
                                    <component :is="icons.issue" class="fill-white" />
                                </div>
                                <div
                                    class="w-6 h-6 rounded-full bg-neutral-400 dark:bg-neutral-600 flex items-center justify-center"
                                >
                                    <component :is="icons.epic" class="fill-white" />
                                </div>
                                <span class="text-sm text-neutral-500 dark:text-neutral-400">Indirectly related</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Active Filters -->
                <div
                    v-if="hasActiveFilters"
                    class="bg-white dark:bg-neutral-950 rounded-xl shadow-xl border border-neutral-200 dark:border-neutral-800 p-4"
                >
                    <h3 class="text-sm font-semibold text-neutral-900 dark:text-white mb-3">Active Filters</h3>
                    <div class="space-y-2">
                        <!-- MR Types -->
                        <div v-if="selectedMrTypes.length > 0" class="space-y-1">
                            <span class="text-xs font-medium text-neutral-500 dark:text-neutral-400">MR Types</span>
                            <div class="flex flex-wrap gap-2">
                                <span
                                    v-for="type in selectedMrTypes"
                                    :key="type"
                                    class="px-2 py-1 text-xs rounded-full bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200"
                                >
                                    {{ type }}
                                </span>
                            </div>
                        </div>

                        <!-- User Created Content -->
                        <div v-if="showUserCreatedEpics || showUserCreatedIssues" class="space-y-1">
                            <span class="text-xs font-medium text-neutral-500 dark:text-neutral-400"
                                >User Created Content</span
                            >
                            <div class="flex flex-wrap gap-2">
                                <span
                                    v-if="showUserCreatedEpics"
                                    class="px-2 py-1 text-xs rounded-full bg-purple-100 dark:bg-purple-900 text-purple-800 dark:text-purple-200"
                                >
                                    Created Epics Only
                                </span>
                                <span
                                    v-if="showUserCreatedIssues"
                                    class="px-2 py-1 text-xs rounded-full bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200"
                                >
                                    Created Issues Only
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </Transition>
    </div>
</template>

<style scoped>
.rotate-180 {
    transform: rotate(180deg);
}
</style>
