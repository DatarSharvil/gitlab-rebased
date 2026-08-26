<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { CalendarHeatmap } from "vue3-calendar-heatmap";
import "vue3-calendar-heatmap/dist/style.css";
import { gsap } from "gsap";
import type { z } from "zod";
import type { epicsSchema } from "../../node/epics/epics_etl";
import type { issuesSchema } from "../../node/issues/issue_etl";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import { activityDays } from "../../utils/activityDays";

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;

const props = defineProps<{
    authoredMergeRequests: MergeRequests;
    reviewedMergeRequests: MergeRequests;
    issues: Issues;
    epics?: Epics;
    gitlabYear: string;
}>();

const containerRef = ref<HTMLElement | null>(null);
const isVisible = ref(false);
const isDark = ref(false);

// Aggregate all contributions by date
const contributionData = computed(() =>
    Array.from(activityDays(props, props.gitlabYear).entries()).map(([date, count]) => ({
        date,
        count,
    })),
);

// Calculate stats
const totalContributions = computed(() => contributionData.value.reduce((sum, d) => sum + d.count, 0));
const activeDays = computed(() => contributionData.value.length);
const maxContributions = computed(() => Math.max(...contributionData.value.map((d) => d.count), 0));

// Date range for the year
const endDate = computed(() => `${props.gitlabYear}-12-31`);

// Color scheme (GitLab orange) - responsive to dark mode
const colorRange = computed(() => {
    if (isDark.value) {
        return ["#1a1a1a", "#5c2c1e", "#8b4513", "#c2410c", "#fc6d26", "#fca326"];
    }
    return ["#f5f5f5", "#fde8e0", "#fcd1c2", "#fca86a", "#fc6d26", "#e24329"];
});

onMounted(() => {
    // Check for dark mode
    isDark.value = document.documentElement.classList.contains("dark");

    // Watch for dark mode changes
    const observer = new MutationObserver(() => {
        isDark.value = document.documentElement.classList.contains("dark");
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    if (containerRef.value) {
        gsap.fromTo(containerRef.value, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.8, ease: "power2.out" });
    }
    setTimeout(() => {
        isVisible.value = true;
    }, 100);
});
</script>

<template>
    <div ref="containerRef" class="p-6">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between mb-6">
            <div>
                <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Contribution Activity</h2>
                <p class="text-sm text-neutral-500 dark:text-neutral-400">
                    Your GitLab contributions throughout {{ gitlabYear }}
                </p>
            </div>
            <div class="flex gap-6 mt-4 lg:mt-0">
                <div class="text-center">
                    <div class="text-2xl font-bold text-neutral-900 dark:text-white">
                        {{ totalContributions.toLocaleString() }}
                    </div>
                    <div class="text-xs text-neutral-500 dark:text-neutral-400">contributions</div>
                </div>
                <div class="text-center">
                    <div class="text-2xl font-bold text-neutral-900 dark:text-white">{{ activeDays }}</div>
                    <div class="text-xs text-neutral-500 dark:text-neutral-400">active days</div>
                </div>
                <div class="text-center">
                    <div class="text-2xl font-bold text-neutral-900 dark:text-white">{{ maxContributions }}</div>
                    <div class="text-xs text-neutral-500 dark:text-neutral-400">max in a day</div>
                </div>
            </div>
        </div>

        <div class="heatmap-container overflow-x-auto pb-4">
            <div class="min-w-[800px]">
                <!-- Skeleton loader -->
                <div v-if="!isVisible" class="animate-pulse">
                    <div class="flex gap-1">
                        <div v-for="week in 53" :key="week" class="flex flex-col gap-1">
                            <div
                                v-for="day in 7"
                                :key="day"
                                class="w-3 h-3 rounded-sm bg-neutral-200 dark:bg-neutral-800"
                            ></div>
                        </div>
                    </div>
                </div>
                <CalendarHeatmap
                    v-else
                    :values="contributionData"
                    :end-date="endDate"
                    :range-color="colorRange"
                    :dark-mode="isDark"
                    :round="2"
                    :max="Math.max(maxContributions, 10)"
                    tooltip-unit="contributions"
                    class="contribution-heatmap"
                />
            </div>
        </div>

        <div class="flex items-center justify-between mt-4">
            <div class="text-xs text-neutral-500 dark:text-neutral-400 max-w-md">
                <details class="cursor-pointer">
                    <summary class="hover:text-neutral-700 dark:hover:text-neutral-300">
                        How are contributions calculated?
                    </summary>
                    <div class="mt-2 pl-2 border-l-2 border-neutral-300 dark:border-neutral-800">
                        <p class="mb-1">• MR created: <span class="font-mono">+2</span></p>
                        <p class="mb-1">• MR merged: <span class="font-mono">+3</span></p>
                        <p class="mb-1">• MR reviewed: <span class="font-mono">+1</span></p>
                        <p class="mb-1">• Issue created: <span class="font-mono">+1</span></p>
                        <p class="mb-1">• Issue closed: <span class="font-mono">+2</span></p>
                        <p class="mb-1">• Epic created: <span class="font-mono">+2</span></p>
                        <p class="mb-1">• Epic closed: <span class="font-mono">+3</span></p>
                    </div>
                </details>
            </div>
            <div class="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                <span>Less</span>
                <div class="flex gap-1">
                    <div
                        v-for="(color, i) in colorRange"
                        :key="i"
                        class="w-3 h-3 rounded-sm"
                        :style="{ backgroundColor: color }"
                    ></div>
                </div>
                <span>More</span>
            </div>
        </div>
    </div>
</template>

<style scoped>
.heatmap-container {
    scrollbar-width: thin;
    scrollbar-color: #d1d5db transparent;
}

.heatmap-container::-webkit-scrollbar {
    height: 6px;
}

.heatmap-container::-webkit-scrollbar-track {
    background: transparent;
}

.heatmap-container::-webkit-scrollbar-thumb {
    background-color: #d1d5db;
    border-radius: 3px;
}

:global(.dark) .heatmap-container::-webkit-scrollbar-thumb {
    background-color: #4b5563;
}

:deep(.vch__container) {
    width: 100%;
}

:deep(.vch__legend) {
    display: none;
}
</style>
