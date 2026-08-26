<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, onUnmounted, ref } from "vue";
import VueApexCharts from "vue3-apexcharts";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import { useDarkModeStore } from "../stores/darkMode";
import { formatNumber } from "../utils";

type PublicMergeRequest = z.infer<typeof mergeRequestsSchema>["publicMergeRequests"][number];
type PrivateMergeRequest = z.infer<typeof mergeRequestsSchema>["privateMergeRequests"][number];
type MergeRequest = PublicMergeRequest | PrivateMergeRequest;

const hasDiffStats = (mr: MergeRequest): mr is PublicMergeRequest => {
    return "diffStats" in mr && Array.isArray(mr.diffStats);
};

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
const isMobile = ref(window.innerWidth < 640);

onMounted(() => {
    darkModeStore.init();

    const handleResize = () => {
        isMobile.value = window.innerWidth < 640;
    };

    window.addEventListener("resize", handleResize);
    handleResize();

    onUnmounted(() => {
        window.removeEventListener("resize", handleResize);
    });
});

const props = defineProps<{
    assignedMRs: z.infer<typeof mergeRequestsSchema>;
    authoredMRs: z.infer<typeof mergeRequestsSchema>;
    reviewedMRs: z.infer<typeof mergeRequestsSchema>;
}>();

const selectedType = ref<"authored" | "reviewed" | "assigned">("authored");
const includePrivate = ref(false);
const selectedProject = ref<string>("all");

const currentStats = computed(() => {
    const statsMap = {
        assigned: props.assignedMRs,
        reviewed: props.reviewedMRs,
        authored: props.authoredMRs,
    };
    return statsMap[selectedType.value];
});

const projects = computed(() => {
    const stats = currentStats.value;
    const projectSet = new Set<string>();

    for (const mr of stats.publicMergeRequests) {
        if (mr.projectFullPath) {
            projectSet.add(mr.projectFullPath);
        }
    }

    return Array.from(projectSet).sort();
});

const mergeRequests = computed(() => {
    const stats = currentStats.value;
    const publicMRs =
        selectedProject.value === "all"
            ? stats.publicMergeRequests
            : stats.publicMergeRequests.filter((mr) => mr.projectFullPath === selectedProject.value);

    const privateMRs = selectedProject.value === "all" && includePrivate.value ? stats.privateMergeRequests : [];

    return [...publicMRs, ...privateMRs];
});

const directoryStats = computed(() => {
    const stats = new Map<string, { count: number; additions: number; deletions: number }>();

    for (const mr of mergeRequests.value) {
        if (!hasDiffStats(mr)) continue;
        for (const diff of mr.diffStats) {
            const path = diff.path;
            const directory = path.split("/").slice(0, -1).join("/") || "/";

            const current = stats.get(directory) ?? {
                count: 0,
                additions: 0,
                deletions: 0,
            };
            stats.set(directory, current);
            current.count++;
            current.additions += diff.additions;
            current.deletions += diff.deletions;
        }
    }

    return Array.from(stats.entries())
        .filter(([directory]) => directory !== "/")
        .map(([directory, data]) => ({
            directory,
            ...data,
            impact: data.additions + data.deletions,
        }))
        .sort((a, b) => b.impact - a.impact);
});

const directoryChartOptions = computed(() => ({
    chart: {
        type: "treemap" as const,
        height: isMobile.value ? 250 : 350,
        foreColor: darkModeStore.isDark ? "#e5e7eb" : "#1f2937",
    },
    tooltip: {
        theme: darkModeStore.isDark ? "dark" : "light",
    },
    plotOptions: {
        treemap: {
            distributed: true,
            enableShades: true,
        },
    },
    legend: {
        show: false,
    },
    title: {
        text: `You've merged code on ${formatNumber(directoryStats.value.length)} directories`,
        align: "center" as const,
        style: {
            fontSize: isMobile.value ? "14px" : "18px",
            color: darkModeStore.isDark ? "#9ca3af" : "#000000",
        },
    },
    dataLabels: {
        enabled: true,
        style: {
            fontSize: isMobile.value ? "10px" : "12px",
        },
        formatter: (text: string, op: { value: number }) => [text, op.value.toLocaleString()],
    },
    colors: [
        "#3B82F6",
        "#10B981",
        "#6366F1",
        "#F59E0B",
        "#EC4899",
        "#8B5CF6",
        "#14B8A6",
        "#F97316",
        "#06B6D4",
        "#84CC16",
    ],
}));

// Root directory stats
const rootDirectoryStats = computed(() => {
    const stats = {
        count: 0,
        additions: 0,
        deletions: 0,
        impact: 0,
    };

    for (const mr of mergeRequests.value) {
        if (!hasDiffStats(mr)) continue;
        for (const diff of mr.diffStats) {
            const directory = diff.path.split("/").slice(0, -1).join("/") || "/";
            if (directory === "/") {
                stats.count++;
                stats.additions += diff.additions;
                stats.deletions += diff.deletions;
                stats.impact = stats.additions + stats.deletions;
            }
        }
    }

    return stats;
});

const directoryChartSeries = computed(() => [
    {
        data: directoryStats.value.map((stat) => ({
            x: stat.directory,
            y: stat.impact,
        })),
    },
]);
</script>

<template>
    <!-- Directory Impact -->
    <div
        class="p-4 sm:p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <h3 class="text-base sm:text-lg font-semibold mb-4 text-neutral-900 dark:text-white">Directory Impact</h3>
        <div class="mb-4 flex flex-col sm:flex-row gap-2 sm:gap-4 sm:items-center">
            <select
                v-model="selectedType"
                class="w-full sm:w-auto bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-md px-3 py-2 text-sm"
            >
                <option value="authored">Authored MRs</option>
                <option value="reviewed">Reviewed MRs</option>
                <option value="assigned">Assigned MRs</option>
            </select>
            <select
                v-model="selectedProject"
                class="w-full sm:w-auto bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-md px-3 py-2 text-sm"
            >
                <option value="all">All Projects</option>
                <option v-for="project in projects" :key="project" :value="project">
                    {{ project }}
                </option>
            </select>
        </div>
        <VueApexCharts
            :type="'treemap' as 'bar'"
            :height="isMobile ? '250' : '350'"
            :options="directoryChartOptions"
            :series="directoryChartSeries"
        />
        <div
            v-if="rootDirectoryStats.count > 0"
            class="mt-3 text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 text-center"
        >
            Note: {{ rootDirectoryStats.count }} files in root directory with
            {{ formatNumber(rootDirectoryStats.impact) }} total changes were excluded
        </div>
    </div>
</template>
